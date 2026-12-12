"use client";

import { useEffect, useRef } from "react";
import { readAnalysis, SEVERITY_TO_AI } from "@/lib/ai/triage";
import { declinedTeamIds, useOpsEvents, type OpsEvent } from "@/lib/field/events";
import { useIncidents } from "@/lib/incident-store";
import { departmentName, zoneName } from "@/lib/labels";
import type { Incident } from "@/lib/types";
import { autoDispatchEvent, needsAutoDispatch, planDispatch, type DispatchPick, type DispatchPlan } from "./plan";

// Execută dispeceratul automat pentru incidentele RIDICATE și CRITICE, imediat după analiză.
// Managerul NU mai aprobă înainte; e anunțat și poate interveni după (întăriri, val nou, apel).
//
// Idempotență (mai multe telefoane + centrul de comandă rulează același hook):
// 1. „Lacătul” e actualizarea condiționată din baza de date: analizat → aprobat reușește o singură dată.
// 2. Toate înregistrările din jurnal au id-uri deterministe (auto-<id>, dispatch-<id>-<echipă>, call-<id>),
//    deci o a doua rulare nu creează notificări sau apeluri duble (cheia primară le respinge).

export const AUTO_DISPATCH_ACTOR = "Sistem · dispecerat automat";
const CHECK_MS = 1500;
const RETRY_MS = 15_000;
// Incidentele analizate demult rămân la om: altfel, la deschiderea aplicației ar pleca echipe la situații terminate.
const MAX_AGE_MS = 10 * 60_000;

interface Options {
  // Cine are prioritate: telefonul care a raportat rulează imediat; ceilalți așteaptă `graceMs`
  // ca să nu se calce pe picioare, dar preiau dacă primul a căzut.
  graceMs: number;
  preferredIds?: string[];
  enabled?: boolean;
}

function analyzedAt(incident: Incident) {
  const entry = [...incident.history].reverse().find((item) => item.status === "analizat");
  return entry ? Date.parse(entry.at) : Date.now();
}

// Managerul a modificat sau a respins propunerea: decizia e a lui.
function managerDecided(events: OpsEvent[], incidentId: string) {
  return events.some(
    (event) => event.incident_id === incidentId && (event.payload.decision === "MODIFY" || event.payload.decision === "REJECT"),
  );
}

function pingMessage(incident: Incident, plan: DispatchPlan, pick: DispatchPick) {
  const triage = incident.triage!;
  const ai = readAnalysis(triage);
  const base = ai?.ping_message?.trim() || `${triage.type} · ${zoneName(incident.zoneId)}: ${triage.summary}`;
  const life =
    triage.severity === "critica"
      ? " Dacă e pusă în pericol viața cuiva, sunați imediat la 112. Nu faceți proceduri medicale pentru care nu sunteți calificați."
      : "";
  const leaves = pick.leaves.length > 0 ? ` Lasă deocamdată: ${pick.leaves.join(", ")}.` : "";
  return `${plan.severity === "critica" ? "CRITIC" : "URGENT"} · ${base}${leaves}${life}`.slice(0, 900);
}

export function useAutoDispatch({ graceMs, preferredIds = [], enabled = true }: Options) {
  const store = useIncidents();
  const ops = useOpsEvents();
  const latest = useRef({ store, ops, preferredIds });
  const jobs = useRef(new Map<string, { next: number; running: boolean; failedLogged: boolean }>());

  useEffect(() => {
    latest.current = { store, ops, preferredIds };
  });

  useEffect(() => {
    if (!enabled) return;

    async function dispatch(incident: Incident, job: { next: number; running: boolean; failedLogged: boolean }) {
      job.running = true;
      try {
        const { store: s, ops: o } = latest.current;
        const plan = planDispatch(incident, s.incidents, declinedTeamIds(o.events, incident.id));
        if (!plan) return;
        const severityAI = SEVERITY_TO_AI[plan.severity];
        const where = zoneName(incident.zoneId);

        const ping = (pick: DispatchPick, role: "assigned" | "reinforcement") =>
          o.add({
            id: `dispatch-${incident.id}-${pick.teamId}`,
            incident_id: incident.id,
            kind: "ping",
            team_id: pick.teamId,
            actor: AUTO_DISPATCH_ACTOR,
            payload: {
              role,
              wave: 1,
              message: pingMessage(incident, plan, pick),
              alert_intensity: plan.severity === "critica" ? "MAX_EMERGENCY_OVERRIDE" : "NORMAL",
              severity: severityAI,
              auto: true,
              distance_meters: pick.distanceMeters,
            },
          });

        if (!plan.primary) {
          // Nu eșuăm în tăcere: alertă explicită pentru manager și director + procedura de escaladare.
          if (!job.failedLogged) {
            job.failedLogged = true;
            await o.add({
              id: `autofail-${incident.id}`,
              incident_id: incident.id,
              kind: "manager_decision",
              team_id: null,
              actor: AUTO_DISPATCH_ACTOR,
              payload: { decision: "AUTO_DISPATCH_FAILED", severity: severityAI, missing: plan.missing, at: new Date().toISOString() },
            });
            await o.add({
              id: `nocrew-${incident.id}`,
              incident_id: incident.id,
              kind: "message",
              team_id: null,
              actor: AUTO_DISPATCH_ACTOR,
              payload: {
                urgent: true,
                kind: "NO_CREW",
                severity: severityAI,
                text: `Nicio echipă eligibilă pentru ${incident.triage!.type} (${where}). Lipsesc: ${plan.missing.map(departmentName).join(", ")}. Managerul sau directorul trebuie să ceară sprijin din alt departament.`,
              },
            });
            // Sprijinul găsit pleacă oricum: mai bine ajunge cineva decât nimeni.
            for (const pick of plan.support) await ping(pick, "reinforcement");
          }
          job.next = Date.now() + RETRY_MS; // reîncercăm: o echipă se poate elibera
          return;
        }

        const ok = await s.approve(incident.id, plan.primary.teamId);
        const now = latest.current.store.incidents.find((item) => item.id === incident.id);
        if (!ok && now?.status === "analizat") {
          job.next = Date.now() + RETRY_MS;
          return;
        }
        if (!ok) return; // altcineva (alt telefon / managerul) a decis deja

        const analysis = readAnalysis(incident.triage);
        await o.add({
          id: `auto-${incident.id}`,
          incident_id: incident.id,
          kind: "manager_decision",
          team_id: plan.primary.teamId,
          actor: AUTO_DISPATCH_ACTOR,
          payload: {
            decision: "AUTO_DISPATCH",
            severity: severityAI,
            team_id: plan.primary.teamId,
            reasons: plan.primary.reasons,
            support: plan.support.map((pick) => ({ team_id: pick.teamId, reasons: pick.reasons })),
            missing: plan.missing,
            notes: plan.notes,
            ai_recommendation: analysis?.primary_staff?.id ?? null,
            followed_ai: analysis?.primary_staff?.id === plan.primary.teamId,
            dispatched_at: new Date().toISOString(),
          },
        });

        const picks = [
          { pick: plan.primary, role: "assigned" as const },
          ...plan.support.map((pick) => ({ pick, role: "reinforcement" as const })),
        ];
        for (const { pick, role } of picks) await ping(pick, role);

        if (picks.length > 1) {
          await o.add({
            id: `call-${incident.id}`,
            incident_id: incident.id,
            kind: "manager_decision",
            team_id: null,
            actor: AUTO_DISPATCH_ACTOR,
            payload: { decision: "CALL_ROOM_CREATED", room: `incident-${incident.id}`, teams: picks.map(({ pick }) => pick.teamId) },
          });
        }
      } finally {
        job.running = false;
      }
    }

    const timer = setInterval(() => {
      const { store: s, ops: o, preferredIds: preferred } = latest.current;
      if (!s.online || o.mode === "loading") return;
      // Pe rând: următorul incident trebuie să vadă echipa abia trimisă ca ocupată.
      if ([...jobs.current.values()].some((job) => job.running)) return;
      for (const incident of s.incidents) {
        if (incident.status !== "analizat" || !needsAutoDispatch(incident)) continue;
        if (Date.now() - analyzedAt(incident) > MAX_AGE_MS) continue;
        if (autoDispatchEvent(o.events, incident.id) || managerDecided(o.events, incident.id)) continue;
        let job = jobs.current.get(incident.id);
        if (!job) {
          const wait = preferred.includes(incident.id) ? 0 : graceMs;
          job = { next: analyzedAt(incident) + wait, running: false, failedLogged: false };
          jobs.current.set(incident.id, job);
        }
        if (Date.now() >= job.next) {
          void dispatch(incident, job);
          return;
        }
      }
    }, CHECK_MS);
    return () => clearInterval(timer);
  }, [enabled, graceMs]);
}
