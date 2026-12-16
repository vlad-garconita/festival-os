"use client";

import { useEffect, useRef } from "react";
import { readAnalysis, SEVERITY_TO_AI } from "@/lib/ai/triage";
import { declinedTeamIds, pingedTeamIds, useOpsEvents, type OpsEvent } from "@/lib/field/events";
import { useIncidents } from "@/lib/incident-store";
import { departmentName, zoneName } from "@/lib/labels";
import { supabase } from "@/lib/supabase";
import type { Incident } from "@/lib/types";
import { autoDispatchEvent, needsAutoDispatch, planDispatch, type DispatchPick, type DispatchPlan } from "./plan";

// Execută dispeceratul automat pentru incidentele RIDICATE și CRITICE, imediat după analiză.
// Managerul NU mai aprobă înainte; e anunțat și poate interveni după (întăriri, val nou, apel).
//
// Siguranță când rulează pe mai multe telefoane + centrul de comandă:
// 1. „Lacătul” e actualizarea condiționată analizat → aprobat. Doar cine a făcut EFECTIV trecerea
//    (rândul întors de update) scrie dispeceratul; dacă managerul a aprobat între timp, nu scriem nimic.
// 2. Toate înregistrările din jurnal au id-uri deterministe (auto-<id>, dispatch-<id>-<echipă>, call-<id>),
//    deci o a doua scriere e respinsă de cheia primară: fără notificări sau apeluri duble.
// 3. Un singur dispecerat odată pe dispozitiv, cu echipele tocmai trimise rezervate: două incidente
//    analizate în aceeași secundă nu primesc aceeași echipă.
// 4. Dacă dispozitivul cade după aprobare dar înainte de notificări, alt dispozitiv le reia.

export const AUTO_DISPATCH_ACTOR = "Sistem · dispecerat automat";
const CHECK_MS = 1500;
const RETRY_MS = 15_000;
const RESERVE_MS = 60_000;
const LOST_RESERVE_MS = 8_000;
// Reluarea notificărilor: doar pentru aprobări recente, după ce scriitorul inițial a avut timp să termine.
const RECOVER_AFTER_MS = 20_000;
const RECOVER_WINDOW_MS = 10 * 60_000;
// Incidentele analizate demult rămân la om: altfel, la deschiderea aplicației ar pleca echipe la situații terminate.
const MAX_AGE_MS = 10 * 60_000;

interface Options {
  // Cine are prioritate: telefonul care a raportat rulează imediat; ceilalți așteaptă `graceMs`
  // ca să nu se calce pe picioare, dar preiau dacă primul a căzut.
  graceMs: number;
  preferredIds?: string[];
  enabled?: boolean;
}

type Claim = "won" | "lost" | "retry";

function enteredAt(incident: Incident, status: Incident["status"]) {
  const entry = [...incident.history].reverse().find((item) => item.status === status);
  return entry ? Date.parse(entry.at) : null;
}

// Managerul sau directorul a modificat ori a respins propunerea: decizia e a lui.
function managerDecided(events: OpsEvent[], incidentId: string) {
  return events.some(
    (event) => event.incident_id === incidentId && ["MODIFY", "REJECT", "DIRECTOR_EDIT"].includes(String(event.payload.decision)),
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

function manuallyApproved(events: OpsEvent[], incidentId: string) {
  return events.some((event) => event.incident_id === incidentId && event.kind === "manager_decision" && event.payload.decision === "APPROVE");
}

export function useAutoDispatch({ graceMs, preferredIds = [], enabled = true }: Options) {
  const store = useIncidents();
  const ops = useOpsEvents();
  const latest = useRef({ store, ops, preferredIds });
  const jobs = useRef(new Map<string, { next: number; failedLogged: boolean }>());
  const reserved = useRef(new Map<string, number>());
  const busy = useRef(false);

  useEffect(() => {
    latest.current = { store, ops, preferredIds };
  });

  useEffect(() => {
    if (!enabled) return;

    function reservedTeams() {
      const now = Date.now();
      for (const [teamId, until] of reserved.current) if (until < now) reserved.current.delete(teamId);
      return [...reserved.current.keys()];
    }

    // Trecerea analizat → aprobat. „won” doar dacă ACEST apel a schimbat rândul.
    async function claim(incident: Incident, teamId: string): Promise<Claim> {
      if (!supabase) {
        // Mod local (un singur browser): store-ul face trecerea în memorie.
        return (await latest.current.store.approve(incident.id, teamId)) ? "won" : "lost";
      }
      const { data, error } = await supabase
        .from("incidents")
        .update({ status: "aprobat", team_id: teamId })
        .eq("id", incident.id)
        .eq("status", "analizat")
        .select("id")
        .abortSignal(AbortSignal.timeout(8000));
      if (error) return "retry";
      return data.length > 0 ? "won" : "lost";
    }

    function sendPing(incident: Incident, plan: DispatchPlan, pick: DispatchPick, role: "assigned" | "reinforcement") {
      return latest.current.ops.add({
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
          severity: SEVERITY_TO_AI[plan.severity],
          auto: true,
          distance_meters: pick.distanceMeters,
        },
      });
    }

    // Scrie auditul, notificările și camera de apel. Idempotent (id-uri deterministe).
    async function announce(incident: Incident, plan: DispatchPlan, primary: DispatchPick, resumed: boolean) {
      const { ops: o } = latest.current;
      const analysis = readAnalysis(incident.triage);
      const severityAI = SEVERITY_TO_AI[plan.severity];
      const support = plan.support.filter((pick) => pick.teamId !== primary.teamId);
      await o.add({
        id: `auto-${incident.id}`,
        incident_id: incident.id,
        kind: "manager_decision",
        team_id: primary.teamId,
        actor: AUTO_DISPATCH_ACTOR,
        payload: {
          decision: "AUTO_DISPATCH",
          severity: severityAI,
          team_id: primary.teamId,
          reasons: primary.reasons,
          support: support.map((pick) => ({ team_id: pick.teamId, reasons: pick.reasons })),
          missing: plan.missing,
          notes: plan.notes,
          ai_recommendation: analysis?.primary_staff?.id ?? null,
          followed_ai: analysis?.primary_staff?.id === primary.teamId,
          resumed,
          dispatched_at: new Date().toISOString(),
        },
      });

      const picks = [{ pick: primary, role: "assigned" as const }, ...support.map((pick) => ({ pick, role: "reinforcement" as const }))];
      for (const { pick, role } of picks) await sendPing(incident, plan, pick, role);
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
    }

    async function dispatch(incident: Incident, job: { next: number; failedLogged: boolean }) {
      const { store: s, ops: o } = latest.current;
      // Sprijinul trimis deja aici rămâne al acestui incident: la reîncercare nu chemăm altă echipă în locul lui.
      const sentHere = pingedTeamIds(o.events, incident.id);
      const reservedElsewhere = reservedTeams().filter((teamId) => !sentHere.includes(teamId));
      const plan = planDispatch(incident, s.incidents, declinedTeamIds(o.events, incident.id), o.events, reservedElsewhere);
      if (!plan) return;

      if (!plan.primary) {
        // Nu eșuăm în tăcere: alertă explicită pentru manager și director + procedura de escaladare.
        if (!job.failedLogged) {
          job.failedLogged = true;
          const where = zoneName(incident.zoneId);
          await o.add({
            id: `autofail-${incident.id}`,
            incident_id: incident.id,
            kind: "manager_decision",
            team_id: null,
            actor: AUTO_DISPATCH_ACTOR,
            payload: { decision: "AUTO_DISPATCH_FAILED", severity: SEVERITY_TO_AI[plan.severity], missing: plan.missing, at: new Date().toISOString() },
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
              severity: SEVERITY_TO_AI[plan.severity],
              text: `Nicio echipă eligibilă pentru ${incident.triage!.type} (${where}). Lipsesc: ${plan.missing.map(departmentName).join(", ")}. Managerul sau directorul trebuie să ceară sprijin din alt departament.`,
            },
          });
          // Sprijinul găsit pleacă oricum: mai bine ajunge cineva decât nimeni.
          for (const pick of plan.support) {
            reserved.current.set(pick.teamId, Date.now() + RESERVE_MS);
            await sendPing(incident, plan, pick, "reinforcement");
          }
        }
        job.next = Date.now() + RETRY_MS; // reîncercăm: o echipă se poate elibera
        return;
      }

      const result = await claim(incident, plan.primary.teamId);
      if (result === "retry") {
        job.next = Date.now() + RETRY_MS;
        return;
      }
      if (result === "lost") {
        // Altcineva (alt telefon / managerul) a decis deja: nu scriem nimic. Cel mai probabil a trimis aceeași echipă,
        // iar noi încă nu am primit vestea: n-o dăm între timp următorului incident.
        reserved.current.set(plan.primary.teamId, Date.now() + LOST_RESERVE_MS);
        return;
      }

      for (const pick of [plan.primary, ...plan.support]) reserved.current.set(pick.teamId, Date.now() + RESERVE_MS);
      await announce(incident, plan, plan.primary, false);
    }

    // Aprobat (de dispecerat) dar fără notificări: dispozitivul a căzut la jumătate. Le reluăm.
    async function resume(incident: Incident) {
      const { store: s, ops: o } = latest.current;
      if (!incident.teamId) return;
      const plan = planDispatch({ ...incident, status: "analizat" }, s.incidents, declinedTeamIds(o.events, incident.id), o.events, reservedTeams());
      if (!plan) return;
      const primary: DispatchPick = {
        teamId: incident.teamId,
        name: incident.teamId,
        departmentId: incident.triage!.departmentId,
        distanceMeters: plan.primary?.teamId === incident.teamId ? plan.primary.distanceMeters : 0,
        reasons: ["Echipa aleasă la dispecerat", "Notificarea a fost reluată automat după o întrerupere a dispozitivului care a trimis-o"],
        leaves: plan.primary?.teamId === incident.teamId ? plan.primary.leaves : [],
      };
      await announce(incident, plan, primary, true);
    }

    const timer = setInterval(() => {
      if (busy.current) return;
      const { store: s, ops: o, preferredIds: preferred } = latest.current;
      if (!s.online || !s.fresh || o.mode === "loading") return;
      const now = Date.now();

      for (const incident of s.incidents) {
        if (!needsAutoDispatch(incident) || autoDispatchEvent(o.events, incident.id)) continue;

        if (incident.status === "analizat") {
          if (now - (enteredAt(incident, "analizat") ?? now) > MAX_AGE_MS || managerDecided(o.events, incident.id)) continue;
          let job = jobs.current.get(incident.id);
          if (!job) {
            const wait = preferred.includes(incident.id) ? 0 : graceMs;
            job = { next: (enteredAt(incident, "analizat") ?? now) + wait, failedLogged: false };
            jobs.current.set(incident.id, job);
          }
          if (now < job.next) continue;
          busy.current = true;
          void dispatch(incident, job).finally(() => (busy.current = false));
          return; // unul pe rând: următorul vede echipele deja rezervate
        }

        if (incident.status === "aprobat" || incident.status === "in_lucru") {
          const approvedAt = enteredAt(incident, "aprobat");
          const recent = approvedAt !== null && now - approvedAt > RECOVER_AFTER_MS && now - approvedAt < RECOVER_WINDOW_MS;
          if (!recent || manuallyApproved(o.events, incident.id)) continue;
          busy.current = true;
          void resume(incident).finally(() => (busy.current = false));
          return;
        }
      }
    }, CHECK_MS);
    return () => clearInterval(timer);
  }, [enabled, graceMs]);
}
