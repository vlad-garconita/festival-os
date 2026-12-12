"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { SEVERITY_FROM_AI } from "@/lib/ai/triage";
import { zoneDistanceMeters } from "@/lib/ai/staff-matching";
import { alertsReady, playAlert, stopAlert, systemNotify, unlockAlerts } from "@/lib/field/alerts";
import { useOpsEvents, type OpsEvent, type StaffAnswer } from "@/lib/field/events";
import { createLocalValue } from "@/lib/field/local-value";
import { concernsDepartment, useNotificationPrefs } from "@/lib/field/notifications";
import { useFieldSession } from "@/lib/field/session";
import { useIncidents } from "@/lib/incident-store";
import { SEVERITY_COLOR, SEVERITY_LABEL, formatTime, teamName, zoneName } from "@/lib/labels";
import { ZONES } from "@/lib/mock-data";
import type { Incident, Severity } from "@/lib/types";
import { MagneticButton } from "./ui/magnetic-button";

// Alertă de urgență pe tot ecranul. Confirmarea (ACK) oprește sunetul, dar NU rezolvă incidentul:
// notificarea rămâne în centrul de notificări și sarcina rămâne deschisă.

const FRESH_MS = 15 * 60_000;

const ackValue = createLocalValue<string[]>("festival-os.field.alert-acks", (raw) => {
  try {
    const parsed: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
});

interface ActiveAlert {
  id: string;
  kind: "dispatch" | "manager_auto" | "no_crew";
  event: OpsEvent;
  incident: Incident;
  severity: Severity;
}

function severityOf(event: OpsEvent, incident: Incident): Severity {
  const fromEvent = event.payload.severity as keyof typeof SEVERITY_FROM_AI | undefined;
  return (fromEvent && SEVERITY_FROM_AI[fromEvent]) || incident.triage?.severity || "medie";
}

// Reper vizual: cea mai apropiată altă zonă a festivalului (din planul real al zonelor).
function landmarkFor(zoneId: string) {
  const zone = ZONES.find((item) => item.id === zoneId);
  if (!zone) return "—";
  const nearest = ZONES.filter((item) => item.id !== zoneId).sort(
    (a, b) => Math.hypot(a.x - zone.x, a.y - zone.y) - Math.hypot(b.x - zone.x, b.y - zone.y),
  )[0];
  return nearest ? `lângă ${nearest.name}` : zone.name;
}

const RANK: Record<Severity, number> = { critica: 0, ridicata: 1, medie: 2, scazuta: 3 };

export function useActiveAlerts() {
  const { incidents } = useIncidents();
  const { events } = useOpsEvents();
  const { session, team, isManager } = useFieldSession();
  const stored = ackValue.useValue();
  const acks = useMemo(() => stored ?? [], [stored]);
  // Doar alertele din ultimele 15 minute dinaintea deschiderii aplicației (plus tot ce vine nou).
  const [cutoff] = useState(() => Date.now() - FRESH_MS);

  const alerts = useMemo<ActiveAlert[]>(() => {
    if (!session) return [];
    const byId = new Map(incidents.map((incident) => [incident.id, incident]));
    const list: ActiveAlert[] = [];
    for (const event of events) {
      if (Date.parse(event.created_at) < cutoff) continue;
      const incident = byId.get(event.incident_id);
      if (!incident || incident.status === "rezolvat") continue;
      if (event.kind === "ping" && team && event.team_id === team.id) {
        list.push({ id: `alert-${event.id}`, kind: "dispatch", event, incident, severity: severityOf(event, incident) });
      }
      if (isManager && concernsDepartment(event, incident, session.departmentId) && event.kind === "manager_decision" && event.payload.decision === "AUTO_DISPATCH") {
        list.push({ id: `alert-${event.id}`, kind: "manager_auto", event, incident, severity: severityOf(event, incident) });
      }
      if (isManager && incident.status === "analizat" && event.kind === "message" && event.payload.kind === "NO_CREW") {
        list.push({ id: `alert-${event.id}`, kind: "no_crew", event, incident, severity: "critica" });
      }
    }
    return list.filter((alert) => !acks.includes(alert.id)).sort((a, b) => RANK[a.severity] - RANK[b.severity] || b.event.created_at.localeCompare(a.event.created_at));
  }, [acks, cutoff, events, incidents, isManager, session, team]);

  return { alerts, acknowledge: (id: string) => ackValue.write([...new Set([...acks, id])].slice(-300)) };
}

export function EmergencyAlert() {
  const { alerts, acknowledge } = useActiveAlerts();
  const { add, events } = useOpsEvents();
  const { team, session, canRunTasks } = useFieldSession();
  const { prefs } = useNotificationPrefs();
  const router = useRouter();
  const announced = useRef(new Set<string>());
  const silent = useRef<ActiveAlert | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const current = alerts[0];

  // Deblocăm sunetul la prima atingere a ecranului (regula de autoplay a browserelor).
  useEffect(() => {
    const unlock = async () => {
      const wasReady = alertsReady();
      await unlockAlerts();
      // Alerta a venit înainte ca sunetul să fie deblocat: o redăm acum, cu sunet.
      const pending = silent.current;
      if (!wasReady && pending) {
        silent.current = null;
        playAlert(pending.severity);
      }
    };
    window.addEventListener("pointerdown", unlock, { once: false, passive: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  useEffect(() => {
    if (!current || announced.current.has(current.id)) return;
    announced.current.add(current.id);
    const urgent = current.severity === "critica" || current.severity === "ridicata";
    // Preferințele obișnuite (vibrație oprită) NU dezactivează alertele critice / ridicate.
    silent.current = alertsReady() ? null : current;
    playAlert(current.severity, { vibrate: urgent || prefs.vibrate });
    if (document.visibilityState !== "visible") {
      void systemNotify(current.severity, `${SEVERITY_LABEL[current.severity]} · ${current.incident.triage?.type ?? "Incident"}`, zoneName(current.incident.zoneId), current.id);
    }
  }, [current, prefs.vibrate]);

  useEffect(() => () => stopAlert(), []);

  if (!current) return null;
  const { incident, severity, event } = current;
  const color = SEVERITY_COLOR[severity];
  const urgent = severity === "critica" || severity === "ridicata";
  const reinforcement = event.payload.role === "reinforcement";
  const distance =
    typeof event.payload.distance_meters === "number"
      ? (event.payload.distance_meters as number)
      : team
        ? zoneDistanceMeters(team.zoneId, incident.zoneId, { metersPerMapUnit: 10 })
        : null;
  const hasCall = events.some((item) => item.incident_id === incident.id && item.payload.decision === "CALL_ROOM_CREATED");

  function done() {
    stopAlert();
    silent.current = null;
    acknowledge(current.id);
  }

  async function respond(answer: StaffAnswer) {
    if (!team) return;
    setBusy(answer);
    if (answer === "POT" && reinforcement) {
      await add({ incident_id: incident.id, kind: "claim", team_id: team.id, actor: session?.name ?? team.name, payload: {} });
    }
    await add({ incident_id: incident.id, kind: "response", team_id: team.id, actor: session?.name ?? team.name, payload: { answer, note: "din alerta de urgență" } });
    setBusy(null);
    done();
    if (answer === "POT") router.push(`/field/incident/${incident.id}`);
  }

  const title =
    current.kind === "no_crew"
      ? "Nicio echipă eligibilă"
      : current.kind === "manager_auto"
        ? "Dispecerat automat pornit"
        : reinforcement
          ? "Ești chemat ca sprijin"
          : "Sarcină de urgență pentru echipa ta";

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="emergency-title"
      aria-describedby="emergency-body"
      className="emergency-alert fixed inset-0 z-[80] flex items-end justify-center p-3 sm:items-center"
      style={{ ["--alert" as string]: color }}
    >
      <div className={`emergency-alert__backdrop ${urgent ? "is-urgent" : ""}`} aria-hidden />
      <div className="emergency-alert__panel glass-float relative w-full max-w-md overflow-hidden rounded-3xl p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="emergency-alert__badge">{SEVERITY_LABEL[severity]}</span>
          <span className="text-xs text-muted">{formatTime(event.created_at)}</span>
        </div>
        <h2 id="emergency-title" className="mt-3 font-sign text-4xl font-extrabold uppercase leading-none" style={{ color }}>
          {title}
        </h2>
        <div id="emergency-body" className="mt-3 space-y-3">
          <p className="text-lg font-bold leading-snug">{incident.triage?.type ?? "Incident"}</p>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-2xl border border-white/10 bg-black/30 p-3 text-sm">
            <div>
              <dt className="text-xs text-muted">Locație</dt>
              <dd className="font-semibold">{zoneName(incident.zoneId)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Distanță</dt>
              <dd className="font-semibold">{distance === null ? "—" : distance === 0 ? "În zona ta" : `~${distance} m`}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Echipă atribuită</dt>
              <dd className="font-semibold">{teamName(incident.teamId)}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted">Reper</dt>
              <dd className="font-semibold">{landmarkFor(incident.zoneId)}</dd>
            </div>
          </dl>
          <p className="text-sm leading-relaxed">
            {current.kind === "no_crew" ? String(event.payload.text ?? "") : (incident.triage?.summary ?? incident.description)}
          </p>
          {incident.triage?.actions[0] && current.kind === "dispatch" && (
            <p className="rounded-xl border px-3 py-2 text-sm font-semibold" style={{ borderColor: color }}>
              De făcut: {incident.triage.actions[0]}
            </p>
          )}
          {severity === "critica" && (
            <p className="text-xs font-semibold leading-relaxed text-[var(--color-critical)]">
              Dacă viața cuiva e în pericol, sunați imediat la 112. Aplicația nu înlocuiește serviciile de urgență.
            </p>
          )}
        </div>

        <div className="mt-4 space-y-2">
          {current.kind === "dispatch" && canRunTasks ? (
            <>
              <MagneticButton variant="primary" size="lg" block onClick={() => respond("POT")} disabled={busy !== null}>
                {busy === "POT" ? "Se trimite…" : "Accept / Confirm"}
              </MagneticButton>
              <div className="grid grid-cols-2 gap-2">
                <MagneticButton variant="ghost" block onClick={() => respond("NU_POT")} disabled={busy !== null}>
                  Nu pot
                </MagneticButton>
                <MagneticButton variant="danger" block onClick={() => respond("INTARIRI")} disabled={busy !== null}>
                  Întăriri
                </MagneticButton>
              </div>
            </>
          ) : (
            <MagneticButton variant="primary" size="lg" block onClick={done}>
              Am văzut · oprește alerta
            </MagneticButton>
          )}
          <div className={`grid gap-2 ${hasCall ? "grid-cols-2" : "grid-cols-1"}`}>
            <Link
              href={`/field/incident/${incident.id}`}
              onClick={done}
              className="mbtn mbtn--secondary mbtn--block"
            >
              Deschide incidentul
            </Link>
            {hasCall && (
              <Link href={`/field/call/${incident.id}`} onClick={done} className="mbtn mbtn--secondary mbtn--block">
                Intră în apel
              </Link>
            )}
          </div>
          {!alertsReady() && (
            <p className="text-center text-[11px] text-muted">Atinge ecranul o dată ca să pornească sunetul alertelor.</p>
          )}
        </div>
      </div>
    </div>
  );
}
