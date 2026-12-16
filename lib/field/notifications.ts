"use client";

import { useEffect, useMemo, useRef } from "react";
import { BRACELET_SCAN } from "@/lib/bracelets";
import { useIncidents } from "@/lib/incident-store";
import { HISTORY_LABEL, zoneName } from "@/lib/labels";
import { TEAMS } from "@/lib/mock-data";
import type { DepartmentId, Incident } from "@/lib/types";
import { deliveredTo, useOpsEvents, type OpsEvent } from "./events";
import { createLocalValue } from "./local-value";
import { useFieldSession } from "./session";
import { useFieldSync } from "./sync";

// Notificările sunt DERIVATE din date reale (incidente + jurnal), nu stocate separat.

export type NotificationKind = "assignment" | "urgent" | "incident_update" | "manager_message" | "task_update" | "manager_queue";

export interface FieldNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  at: string;
  incidentId: string;
  urgent: boolean;
  href: string;
}

export interface NotificationPrefs {
  urgentOnly: boolean;
  vibrate: boolean;
}

const readValue = createLocalValue<string[]>("festival-os.field.read-notifications", (raw) => {
  try {
    const parsed: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
});

export const prefsValue = createLocalValue<NotificationPrefs>("festival-os.field.notification-prefs", (raw) => {
  try {
    return { urgentOnly: false, vibrate: true, ...(JSON.parse(raw ?? "{}") as Partial<NotificationPrefs>) };
  } catch {
    return { urgentOnly: false, vibrate: true };
  }
});

export function useNotificationPrefs() {
  const prefs = prefsValue.useValue() ?? { urgentOnly: false, vibrate: true };
  return { prefs, setPrefs: (next: NotificationPrefs) => prefsValue.write(next) };
}

// Managerul e anunțat și când incidentul e al altui departament, dar pleacă o echipă de-a lui ca sprijin.
export function concernsDepartment(event: OpsEvent, incident: Incident | undefined, departmentId: DepartmentId) {
  if (incident?.triage?.departmentId === departmentId) return true;
  const support = (event.payload.support as { team_id: string }[] | undefined) ?? [];
  return support.some((pick) => TEAMS.find((team) => team.id === pick.team_id)?.departmentId === departmentId);
}

export function useNotifications() {
  const { incidents } = useIncidents();
  const { events } = useOpsEvents();
  const { session, team, isManager } = useFieldSession();
  const { myReportIds } = useFieldSync();
  const read = readValue.useValue() ?? [];
  const { prefs } = useNotificationPrefs();

  const all = useMemo<FieldNotification[]>(() => {
    if (!session) return [];
    const inDepartment = (incident: (typeof incidents)[number] | undefined) => incident?.triage?.departmentId === session.departmentId;
    const list: FieldNotification[] = [];
    const byId = new Map(incidents.map((incident) => [incident.id, incident]));

    for (const event of events) {
      const incident = byId.get(event.incident_id);
      const where = incident ? zoneName(incident.zoneId) : "";
      if (event.kind === "ping" && team && event.team_id === team.id) {
        const reinforcement = event.payload.role === "reinforcement";
        list.push({
          id: `ping-${event.id}`,
          kind: "assignment",
          title: reinforcement ? `Cerere de întărire · val ${event.payload.wave ?? 1}` : "Sarcină nouă pentru echipa ta",
          body: String(event.payload.message ?? where),
          at: event.created_at,
          incidentId: event.incident_id,
          urgent: event.payload.alert_intensity === "MAX_EMERGENCY_OVERRIDE" || event.payload.severity === "HIGH" || event.payload.severity === "CRITICAL",
          href: `/field/incident/${event.incident_id}`,
        });
      }
      if (event.kind === "message" && event.payload.kind !== BRACELET_SCAN && (event.team_id === team?.id || event.team_id === null)) {
        list.push({
          id: `msg-${event.id}`,
          kind: "manager_message",
          title: `Mesaj de la ${event.actor}`,
          body: String(event.payload.text ?? ""),
          at: event.created_at,
          incidentId: event.incident_id,
          urgent: event.payload.urgent === true,
          href: `/field/incident/${event.incident_id}`,
        });
      }
      if (isManager && concernsDepartment(event, incident, session.departmentId) && event.kind === "manager_decision" && event.payload.decision === "AUTO_DISPATCH") {
        list.push({
          id: `auto-${event.id}`,
          kind: "manager_queue",
          title: `Dispecerat automat · ${TEAMS.find((item) => item.id === event.team_id)?.name ?? event.team_id}`,
          body: `${incident?.triage?.type ?? "Incident"} · ${where}. Trimis fără aprobare; poți interveni.`,
          at: event.created_at,
          incidentId: event.incident_id,
          urgent: true,
          href: `/field/incident/${event.incident_id}`,
        });
      }
      if (isManager && inDepartment(incident) && event.kind === "response" && (event.payload.answer === "NU_POT" || event.payload.answer === "OCUPAT" || event.payload.answer === "INTARIRI")) {
        const teamLabel = TEAMS.find((item) => item.id === event.team_id)?.name ?? event.team_id;
        list.push({
          id: `resp-${event.id}`,
          kind: "manager_queue",
          title: event.payload.answer === "INTARIRI" ? `${teamLabel} cere întăriri` : `${teamLabel} nu poate prelua`,
          body: `${where}. Poți rula valul următor de notificări.`,
          at: event.created_at,
          incidentId: event.incident_id,
          urgent: true,
          href: `/field/incident/${event.incident_id}`,
        });
      }
    }

    for (const incident of incidents) {
      const where = zoneName(incident.zoneId);
      if (myReportIds.includes(incident.id)) {
        for (const entry of incident.history.slice(1)) {
          list.push({
            id: `upd-${incident.id}-${entry.status}`,
            kind: "incident_update",
            title: `Raportul tău: ${HISTORY_LABEL[entry.status].toLowerCase()}`,
            body: incident.triage?.type ? `${incident.triage.type} · ${where}` : where,
            at: entry.at,
            incidentId: incident.id,
            urgent: false,
            href: `/field/incident/${incident.id}`,
          });
        }
      }
      if (team && incident.teamId === team.id) {
        for (const entry of incident.history.filter((item) => item.status === "aprobat" || item.status === "rezolvat")) {
          list.push({
            id: `task-${incident.id}-${entry.status}`,
            kind: "task_update",
            title: entry.status === "aprobat" ? (entry.actor.startsWith("Sistem") ? "Sarcină trimisă automat" : "Sarcină aprobată de manager") : "Sarcină închisă",
            body: `${incident.triage?.type ?? "Incident"} · ${where}`,
            at: entry.at,
            incidentId: incident.id,
            urgent: entry.status === "aprobat" && incident.triage?.severity === "critica",
            href: `/field/incident/${incident.id}`,
          });
        }
      }
      if (incident.status !== "rezolvat" && incident.triage?.severity === "critica" && incident.zoneId === team?.zoneId) {
        list.push({
          id: `urgent-${incident.id}`,
          kind: "urgent",
          title: `Alertă critică în zona ta · ${where}`,
          body: incident.triage.summary,
          at: incident.history.at(-1)?.at ?? incident.history[0].at,
          incidentId: incident.id,
          urgent: true,
          href: `/field/incident/${incident.id}`,
        });
      }
      if (isManager && inDepartment(incident) && incident.status === "analizat") {
        list.push({
          id: `queue-${incident.id}`,
          kind: "manager_queue",
          title: "Propunere AI de aprobat",
          body: `${incident.triage?.type ?? "Incident"} · ${where}`,
          at: incident.history.at(-1)?.at ?? incident.history[0].at,
          incidentId: incident.id,
          urgent: incident.triage?.severity === "critica",
          href: `/field/incident/${incident.id}`,
        });
      }
    }

    const unique = [...new Map(list.map((item) => [item.id, item])).values()];
    return unique.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 80);
  }, [events, incidents, isManager, myReportIds, session, team]);

  const visible = prefs.urgentOnly ? all.filter((item) => item.urgent) : all;
  const unread = visible.filter((item) => !read.includes(item.id));

  return {
    notifications: visible,
    unreadCount: unread.length,
    isRead: (id: string) => read.includes(id),
    markAllRead: () => readValue.write([...new Set([...read, ...all.map((item) => item.id)])].slice(-500)),
  };
}

// Confirmarea livrării: când telefonul echipei primește un ping, scrie „ack” în jurnal.
// Doar așa managerul vede „livrat”.
export function useDeliveryAcks() {
  const { events, add, mode } = useOpsEvents();
  const { team, session } = useFieldSession();
  const acked = useRef(new Set<string>());

  useEffect(() => {
    // din copia de pe telefon nu confirmăm nimic: poate am confirmat deja
    if (!team || mode === "loading") return;
    const fresh = events.filter(
      (event) => event.kind === "ping" && event.team_id === team.id && !acked.current.has(event.id) && !deliveredTo(events, event.id),
    );
    if (fresh.length === 0) return;
    for (const ping of fresh) {
      acked.current.add(ping.id);
      void add({
        incident_id: ping.incident_id,
        kind: "ack",
        team_id: team.id,
        actor: session?.name ?? team.name,
        payload: { ping_id: ping.id },
      });
    }
    // Sunetul și vibrația pe nivel de gravitate le face alerta de urgență (emergency-alert.tsx).
  }, [add, events, mode, session?.name, team]);
}
