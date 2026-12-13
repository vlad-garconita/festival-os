import { departmentName } from "./labels";
import { TEAMS } from "./mock-data";
import type { DepartmentId, Incident } from "./types";

// Ierarhia: personal de teren → șef de echipă → manager de departament → director operațional.
export type Role = "director" | "manager" | "team_lead" | "staff";

export const ROLE_LABEL: Record<Role, string> = {
  director: "Director operațional",
  manager: "Manager de departament",
  team_lead: "Șef de echipă",
  staff: "Personal de teren",
};

export const MANAGER_TITLE: Record<DepartmentId, string> = {
  securitate: "Manager Securitate",
  medical: "Coordonator medical",
  tehnic: "Manager Producție și Tehnic",
  logistica: "Manager Operațiuni și Logistică",
  curatenie: "Coordonator Voluntari și Curățenie",
};

const TEAM_LEAD_TITLE: Partial<Record<DepartmentId, string>> = {
  medical: "Lider clinic",
};

const STAFF_TITLE: Record<DepartmentId, string> = {
  securitate: "Agent de securitate",
  medical: "Paramedic sau prim-ajutorist",
  tehnic: "Tehnician",
  logistica: "Personal logistică",
  curatenie: "Voluntar",
};

export function roleTitle(role: Role, departmentId: DepartmentId | null) {
  if (role === "director" || !departmentId) return ROLE_LABEL[role];
  if (role === "manager") return MANAGER_TITLE[departmentId];
  if (role === "team_lead") return TEAM_LEAD_TITLE[departmentId] ?? ROLE_LABEL.team_lead;
  return STAFF_TITLE[departmentId];
}

export const MANAGER_DEADLINE_MS = 2 * 60_000;

export interface Escalation {
  reason: "critica" | "intarziat" | "fara_echipe";
  label: string;
}

interface Event {
  incident_id: string;
  kind: string;
  team_id: string | null;
  payload: Record<string, unknown>;
}

function waitingSince(incident: Incident) {
  const entry = incident.history.find((item) => item.status === "analizat");
  return entry ? Date.parse(entry.at) : null;
}

export function managerTimeLeft(incident: Incident, now: number) {
  const since = waitingSince(incident);
  if (incident.status !== "analizat" || since === null) return null;
  return Math.max(0, since + MANAGER_DEADLINE_MS - now);
}

// Ultimul răspuns al fiecărei echipe, pentru un incident.
function answers(events: Event[], incidentId: string) {
  const last = new Map<string, unknown>();
  for (const event of events) {
    // SOSIT (echipa a ajuns) nu înlocuiește un refuz sau o cerere de întăriri.
    if (event.incident_id === incidentId && event.kind === "response" && event.team_id && event.payload.answer !== "SOSIT") {
      last.set(event.team_id, event.payload.answer);
    }
  }
  return last;
}

function needsMorePeople(incident: Incident, incidents: Incident[], events: Event[]) {
  const replies = answers(events, incident.id);
  const refused = [...replies].filter(([, answer]) => answer === "NU_POT" || answer === "OCUPAT").map(([id]) => id);
  const assignedRefused = incident.teamId !== null && refused.includes(incident.teamId);
  if (!assignedRefused && ![...replies.values()].includes("INTARIRI")) return false;

  // Problema e rezolvată dacă altă echipă a preluat sarcina după ultima cerere.
  const own = events.filter((event) => event.incident_id === incident.id);
  const lastRequest = own.findLastIndex(
    (event) => event.kind === "response" && ["NU_POT", "OCUPAT", "INTARIRI"].includes(String(event.payload.answer)),
  );
  if (own.slice(lastRequest + 1).some((event) => event.kind === "claim")) return false;

  const busy = new Set(
    incidents.filter((item) => item.status === "aprobat" || item.status === "in_lucru").map((item) => item.teamId),
  );
  return !TEAMS.some(
    (team) => team.departmentId === incident.triage?.departmentId && !busy.has(team.id) && !refused.includes(team.id),
  );
}

// Ce urcă la director. Managerul păstrează dreptul să decidă: hotărăște primul care apucă.
export function escalationOf(incident: Incident, incidents: Incident[], events: Event[], now: number): Escalation | null {
  if (!incident.triage) return null;
  const department = departmentName(incident.triage.departmentId);
  if (incident.status === "analizat") {
    if (managerTimeLeft(incident, now) === 0) return { reason: "intarziat", label: "Managerul nu a răspuns în 2 minute" };
    if (incident.triage.severity === "critica") return { reason: "critica", label: "Critic: ajunge direct și la director" };
    return null;
  }
  if ((incident.status === "aprobat" || incident.status === "in_lucru") && needsMorePeople(incident, incidents, events)) {
    return { reason: "fara_echipe", label: `${department} nu mai are echipe libere` };
  }
  return null;
}

// Baza de date scrie doar „Manager”. Numele celui care a decis vine din jurnalul incident_events.
export function withDecisionNames(incident: Incident, events: (Event & { actor: string })[]): Incident {
  const decisions = events.filter((event) => event.incident_id === incident.id && event.kind === "manager_decision");
  if (decisions.length === 0) return incident;
  const approved = decisions.find((event) => event.payload.decision === "APPROVE" || event.payload.decision === "AUTO_DISPATCH")?.actor;
  const analyzed = decisions.find((event) => event.payload.decision === "MANUAL_TRIAGE")?.actor;
  return {
    ...incident,
    history: incident.history.map((entry) => {
      if (entry.actor !== "Manager") return entry;
      const actor = entry.status === "aprobat" ? approved : entry.status === "analizat" ? analyzed : undefined;
      return actor ? { ...entry, actor } : entry;
    }),
  };
}
