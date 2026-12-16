import type { Incident } from "@/lib/types";

// Ce face fiecare echipă trimisă la un incident. Un singur calcul, folosit de hartă, de cifre, de banda
// echipelor și de recomandare, ca să nu arate fiecare altceva. Fișierul importă doar tipuri.

/** trimisă = nu a răspuns încă; confirmată = a acceptat sau a început; ajunsă = a apăsat „Am ajuns” */
export type CrewState = "trimisa" | "confirmata" | "ajunsa";

export interface Crew {
  teamId: string;
  state: CrewState;
  /** de când a fost trimisă; `null` dacă jurnalul nu știe */
  since: string | null;
}

export interface CrewEvent {
  incident_id: string;
  kind: string;
  team_id: string | null;
  payload: Record<string, unknown>;
  created_at?: string;
}

const NONE: readonly CrewEvent[] = [];

export const isActive = ({ status }: Incident) => status === "aprobat" || status === "in_lucru";

/** Jurnalul împărțit o dată pe incidente: la sute de incidente nu îl parcurgem de sute de ori. */
export function eventsByIncident<Event extends CrewEvent>(events: readonly Event[]) {
  const map = new Map<string, Event[]>();
  for (const event of events) {
    const list = map.get(event.incident_id);
    if (list) list.push(event);
    else map.set(event.incident_id, [event]);
  }
  return map;
}

/**
 * Echipele care se ocupă de un incident aprobat sau în lucru: principala și sprijinul, fără cele care au refuzat.
 * `events`: jurnalul, în ordinea timpului; pot fi și evenimentele altor incidente.
 */
export function crewsOf(incident: Incident, events: readonly CrewEvent[] = NONE): Crew[] {
  if (!isActive(incident)) return [];
  const last = incident.history.at(-1)?.at ?? null;
  const crews = new Map<string, Crew & { refused: string | null }>();
  if (incident.teamId) {
    const approved = incident.history.findLast((entry) => entry.status === "aprobat")?.at ?? last;
    crews.set(incident.teamId, { teamId: incident.teamId, state: "trimisa", since: approved, refused: null });
  }
  for (const { incident_id, team_id, kind, payload, created_at } of events) {
    if (incident_id !== incident.id || !team_id) continue;
    if ((kind === "ping" || kind === "claim") && !crews.has(team_id)) {
      crews.set(team_id, { teamId: team_id, state: "trimisa", since: created_at ?? null, refused: null });
    }
    const crew = crews.get(team_id);
    if (!crew) continue;
    const answer = kind === "claim" ? "POT" : kind === "response" ? payload.answer : null;
    if (answer === "NU_POT" || answer === "OCUPAT") crew.refused = created_at ?? "";
    else if (answer === "SOSIT") Object.assign(crew, { state: "ajunsa", refused: null });
    else if (answer === "POT" || answer === "INTARIRI") Object.assign(crew, { state: crew.state === "ajunsa" ? "ajunsa" : "confirmata", refused: null });
  }
  // „În lucru” îl apasă echipa principală: înseamnă că a pornit, chiar dacă nu a răspuns la alertă sau a refuzat înainte.
  const main = incident.teamId ? crews.get(incident.teamId) : undefined;
  if (main && incident.status === "in_lucru") {
    const started = incident.history.findLast((entry) => entry.status === "in_lucru")?.at ?? "";
    if (main.refused !== null && Date.parse(started) > Date.parse(main.refused)) main.refused = null;
    if (main.state === "trimisa") main.state = "confirmata";
  }
  return [...crews.values()].filter((crew) => crew.refused === null).map(({ teamId, state, since }) => ({ teamId, state, since }));
}

/** Critic și nimeni nu se ocupă de el: încă fără echipă, sau toate cele trimise au refuzat. */
export function isUncovered(incident: Incident, events: readonly CrewEvent[] = NONE) {
  if (incident.triage?.severity !== "critica" || incident.status === "rezolvat") return false;
  return crewsOf(incident, events).length === 0;
}

/**
 * Echipele care nu pot fi trimise acum în altă parte: cele de mai sus și echipa principală care a refuzat
 * (incidentul e încă al ei până îl ia alta, iar ea a spus că nu poate).
 */
export function busyTeamIds(incidents: readonly Incident[], events: readonly CrewEvent[] = NONE): Set<string> {
  const log = eventsByIncident(events);
  const ids = new Set<string>();
  for (const incident of incidents) {
    if (!isActive(incident)) continue;
    if (incident.teamId) ids.add(incident.teamId);
    for (const crew of crewsOf(incident, log.get(incident.id))) ids.add(crew.teamId);
  }
  return ids;
}
