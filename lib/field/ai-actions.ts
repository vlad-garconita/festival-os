"use client";

import { useCallback } from "react";
import { useIncidents } from "@/lib/incident-store";
import { teamPing } from "@/lib/dispatch/ping";
import { supabase } from "@/lib/supabase";
import type { AIIncidentAnalysis } from "@/lib/ai/schema";
import { readAnalysis, toTriage } from "@/lib/ai/triage";
import type { AIRequestBody, AIResponseBody } from "@/lib/ai/types";
import type { DepartmentId, Incident, Severity } from "@/lib/types";
import { currentWave, declinedTeamIds, eventsFor, pingedTeamIds, reinforcementsRequested, useOpsEvents, type OpsEvent } from "./events";
import { useFieldSession } from "./session";

// Fluxul human-in-the-loop, pe partea de client:
// AI recomandă (server) → managerul aprobă / modifică / respinge → notificări → răspunsuri → val următor.
// Fiecare pas lasă o urmă în jurnal (incident_events) pentru audit.

export async function requestAnalysis(body: AIRequestBody): Promise<AIResponseBody> {
  try {
    const response = await fetch("/api/ai/incident", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(70_000),
    });
    const data = (await response.json()) as AIResponseBody;
    return data;
  } catch {
    return { ok: false, reason: "Serviciul AI nu poate fi contactat (fără internet sau timeout)." };
  }
}

// Analiza curentă: ultima rulare AI din jurnal (include override-uri și valuri), altfel cea din triage.
export function latestAnalysis(events: OpsEvent[], incident: Incident): AIIncidentAnalysis | null {
  const fromLog = eventsFor(events, incident.id)
    .filter((event) => event.kind === "ai_analysis" && event.payload.ok === true)
    .at(-1)?.payload.analysis as AIIncidentAnalysis | undefined;
  return fromLog ?? readAnalysis(incident.triage);
}

export function lastAIFailure(events: OpsEvent[], incidentId: string) {
  const last = eventsFor(events, incidentId)
    .filter((event) => event.kind === "ai_analysis")
    .at(-1);
  return last && last.payload.ok === false ? (last.payload.reason as string) : null;
}

export function useAIActions() {
  const store = useIncidents();
  const { events, add } = useOpsEvents();
  const { signature: actor } = useFieldSession();

  const log = useCallback(
    (incidentId: string, result: AIResponseBody, extra: Record<string, unknown> = {}) =>
      add({
        incident_id: incidentId,
        kind: "ai_analysis",
        team_id: null,
        actor: result.ok ? `AI · ${result.model}` : "AI",
        payload: result.ok
          ? { ok: true, mode: result.analysis.mode_used, analysis: result.analysis, corrections: result.corrections, ...extra }
          : { ok: false, reason: result.reason, ...extra },
      }),
    [add],
  );

  const body = useCallback(
    (incident: Incident, extra: Partial<AIRequestBody>): AIRequestBody => ({
      mode: "INITIAL_TRIAGE",
      incident_id: incident.id,
      ...(store.live ? {} : { incidents: store.incidents }),
      ...extra,
    }),
    [store.live, store.incidents],
  );

  // A. INITIAL_TRIAGE: analiza se salvează în incidents.triage (raportat → analizat),
  // exact cum o citește deja centrul de comandă.
  const runInitialTriage = useCallback(
    async (incident: Incident) => {
      const result = await requestAnalysis(body(incident, { mode: "INITIAL_TRIAGE" }));
      await log(incident.id, result);
      if (result.ok && incident.status === "raportat") await store.saveTriage(incident.id, toTriage(result.analysis));
      return result;
    },
    [body, log, store],
  );

  // B. MANAGER_OVERRIDE: decizia managerului e sursa adevărului; AI-ul doar adaptează personalul și mesajul.
  const runOverride = useCallback(
    async (incident: Incident, instruction: string, decision: "MODIFY" | "REJECT") => {
      await add({
        incident_id: incident.id,
        kind: "manager_decision",
        team_id: null,
        actor,
        payload: { decision, instruction },
      });
      const result = await requestAnalysis(body(incident, { mode: "MANAGER_OVERRIDE", manager_custom_solution: instruction }));
      await log(incident.id, result, { instruction });
      if (result.ok && supabase && incident.status === "analizat") {
        // Analiza se poate actualiza cât timp incidentul așteaptă aprobarea (regula din trigger-ul tabelei).
        const triage = toTriage(result.analysis, { by: actor, at: new Date().toISOString(), instruction });
        await supabase.from("incidents").update({ triage }).eq("id", incident.id).eq("status", "analizat");
      }
      return result;
    },
    [actor, add, body, log],
  );

  // C. WAVE_ESCALATION_OR_REROUTE: exclude cine a fost deja notificat sau a refuzat.
  const runWave = useCallback(
    async (incident: Incident, fieldUpdate: string | null) => {
      const pinged = pingedTeamIds(events, incident.id);
      const alreadyPinged = incident.teamId ? [...new Set([...pinged, incident.teamId])] : pinged;
      const result = await requestAnalysis(
        body(incident, {
          mode: "WAVE_ESCALATION_OR_REROUTE",
          ping_wave: Math.max(1, currentWave(events, incident.id)) + 1,
          already_pinged_ids: alreadyPinged,
          declined_or_unavailable_ids: declinedTeamIds(events, incident.id),
          reinforcements_requested: reinforcementsRequested(events, incident.id),
          field_update_context: fieldUpdate,
        }),
      );
      await log(incident.id, result);
      return result;
    },
    [body, events, log],
  );

  // NotificationService: un „ping” e o înregistrare în jurnal pentru echipa vizată.
  // Livrarea e confirmată doar când aplicația echipei scrie „ack”; până atunci UI-ul spune „trimis, neconfirmat”.
  const sendPings = useCallback(
    async (incident: Incident, analysis: AIIncidentAnalysis, teamIds: string[], role: "assigned" | "reinforcement") => {
      for (const teamId of teamIds) {
        const target = analysis.ping_targets.find((item) => item.id === teamId);
        await add({
          incident_id: incident.id,
          kind: "ping",
          team_id: teamId,
          actor,
          payload: {
            role,
            wave: analysis.ping_wave,
            message: analysis.ping_message,
            alert_intensity: target?.alert_intensity ?? (analysis.severity === "CRITICAL" ? "MAX_EMERGENCY_OVERRIDE" : "NORMAL"),
            severity: analysis.severity,
          },
        });
      }
    },
    [actor, add],
  );

  const approve = useCallback(
    async (incident: Incident, teamId: string, analysis: AIIncidentAnalysis | null) => {
      const ok = await store.approve(incident.id, teamId);
      if (!ok) return false;
      await add({
        incident_id: incident.id,
        kind: "manager_decision",
        team_id: teamId,
        actor,
        payload: { decision: "APPROVE", team_id: teamId, followed_ai: analysis?.primary_staff?.id === teamId },
      });
      if (!analysis) {
        await add(teamPing(incident, teamId, actor, "assigned"));
      } else {
        await sendPings(incident, analysis, [teamId], "assigned");
        const extra = analysis.ping_staff_ids.filter((id) => id !== teamId);
        if (extra.length) await sendPings(incident, analysis, extra, "reinforcement");
      }
      return true;
    },
    [actor, add, sendPings, store],
  );

  // Fallback fără AI: managerul completează analiza manual și poate continua fluxul.
  const saveManualTriage = useCallback(
    async (incident: Incident, input: { type: string; severity: Severity; departmentId: DepartmentId; summary: string; actions: string[] }) => {
      const ok = await store.saveTriage(incident.id, { ...input, source: "manual" });
      if (ok) {
        await add({ incident_id: incident.id, kind: "manager_decision", team_id: null, actor, payload: { decision: "MANUAL_TRIAGE" } });
      }
      return ok;
    },
    [actor, add, store],
  );

  return { runInitialTriage, runOverride, runWave, approve, sendPings, saveManualTriage };
}
