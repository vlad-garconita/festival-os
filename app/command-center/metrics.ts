/**
 * Calcule pentru Centrul de comandă.
 *
 * Toate funcțiile sunt pure: primesc datele ca parametri (incidente, echipe, zone, ora curentă)
 * și nu citesc nimic global. Nu importă date, deci nu depinde de festivalul
 * din `lib/mock-data.ts` și poate fi testat cu date inventate.
 */
import { busyTeamIds, crewsOf, eventsByIncident, isActive, type CrewEvent } from "@/lib/dispatch/crews";
import type { DepartmentId, Incident, IncidentStatus, Severity, Team, Zone } from "@/lib/types";

// ---------------------------------------------------------------------------
// Constante
// ---------------------------------------------------------------------------

export const INCIDENT_STATUSES: readonly IncidentStatus[] = ["raportat", "analizat", "aprobat", "in_lucru", "rezolvat"];
export const SEVERITIES: readonly Severity[] = ["critica", "ridicata", "medie", "scazuta"];

/** Statusuri în care echipa alocată este ocupată. */
const ACTIVE_STATUSES: readonly IncidentStatus[] = ["aprobat", "in_lucru"];

/** Perioada din care se calculează timpii medii. */
const AVERAGE_WINDOW_MS = 24 * 60 * 60_000;

const SEVERITY_RANK: Record<Severity, number> = { critica: 0, ridicata: 1, medie: 2, scazuta: 3 };
/** Incidentele încă neanalizate se ordonează după cele cu severitate cunoscută. */
const UNKNOWN_SEVERITY_RANK = SEVERITIES.length;

/** Ordinea grupurilor în listă: decizia managerului, rapoarte noi, intervenții, rezolvate. */
const STATUS_GROUP: Record<IncidentStatus, number> = {
  analizat: 0,
  raportat: 1,
  aprobat: 2,
  in_lucru: 2,
  rezolvat: 3,
};

// ---------------------------------------------------------------------------
// Timp
// ---------------------------------------------------------------------------

/** Transformă un șir ISO în milisecunde; `null` dacă lipsește sau e invalid. */
export function parseTime(value: string | null | undefined): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Momentul în care incidentul a ajuns prima dată în `status` (din `history`), sau `null`.
 * Pentru `rezolvat`, ultima dată: directorul îl poate redeschide.
 */
export function statusReachedAt(incident: Incident, status: IncidentStatus): number | null {
  const history = incident.history ?? [];
  for (const entry of status === "rezolvat" ? [...history].reverse() : history) {
    if (entry.status === status) {
      const ms = parseTime(entry.at);
      if (ms !== null) return ms;
    }
  }
  return null;
}

/**
 * Momentul raportării. Folosește intrarea `raportat`; dacă lipsește, cea mai veche
 * intrare validă din istoric. `null` dacă nu există niciun timp valid.
 */
export function reportedAt(incident: Incident): number | null {
  const reported = statusReachedAt(incident, "raportat");
  if (reported !== null) return reported;
  let earliest: number | null = null;
  for (const entry of incident.history ?? []) {
    const ms = parseTime(entry.at);
    if (ms !== null && (earliest === null || ms < earliest)) earliest = ms;
  }
  return earliest;
}

/** Diferența `end - start` în ms; `null` dacă lipsește un capăt sau rezultatul e negativ. */
function span(start: number | null, end: number | null): number | null {
  if (start === null || end === null) return null;
  const ms = end - start;
  return ms >= 0 ? ms : null;
}

export interface IncidentDurations {
  /** raportat → analizat */
  toTriage: number | null;
  /** raportat → aprobat (echipă trimisă) */
  toApproval: number | null;
  /** raportat → rezolvat */
  toResolution: number | null;
}

/** Duratele de răspuns ale unui incident, în ms. */
export function incidentDurations(incident: Incident): IncidentDurations {
  const start = reportedAt(incident);
  return {
    toTriage: span(start, statusReachedAt(incident, "analizat")),
    toApproval: span(start, statusReachedAt(incident, "aprobat")),
    toResolution: span(start, statusReachedAt(incident, "rezolvat")),
  };
}

/** Cât timp a trecut de la raportare până la `now` (ms); `null` fără timp de raportare. */
export function elapsedSinceReport(incident: Incident, now: number): number | null {
  return span(reportedAt(incident), now);
}

/** Media valorilor numerice valide; `null` dacă nu există niciuna. */
export function average(values: readonly (number | null | undefined)[]): number | null {
  let sum = 0;
  let count = 0;
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value)) {
      sum += value;
      count += 1;
    }
  }
  return count > 0 ? sum / count : null;
}

/**
 * Formatează o durată pentru UI: „sub 1 min”, „7 min”, „1 h 05 min”, „peste 24 h”.
 * „–” pentru `null`. Peste o zi detaliul nu mai e util operațional.
 */
export function formatDuration(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return "–";
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "sub 1 min";
  if (minutes < 60) return `${minutes} min`;
  if (minutes >= 24 * 60) return "peste 24 h";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${hours} h ${String(rest).padStart(2, "0")} min`;
}

// ---------------------------------------------------------------------------
// Numărători și sumar
// ---------------------------------------------------------------------------

export function isOpen(incident: Incident): boolean {
  return incident.status !== "rezolvat";
}

/** Numărul de incidente pe fiecare status (toate cheile prezente, inclusiv cu 0). */
export function countByStatus(incidents: readonly Incident[]): Record<IncidentStatus, number> {
  const counts = Object.fromEntries(INCIDENT_STATUSES.map((status) => [status, 0])) as Record<IncidentStatus, number>;
  for (const incident of incidents) counts[incident.status] += 1;
  return counts;
}

/** Incidentele deschise pe severitate; `neanalizat` = fără analiză AI încă. */
export function countOpenBySeverity(incidents: readonly Incident[]): Record<Severity | "neanalizat", number> {
  const counts = { critica: 0, ridicata: 0, medie: 0, scazuta: 0, neanalizat: 0 };
  for (const incident of incidents) {
    if (!isOpen(incident)) continue;
    counts[incident.triage ? incident.triage.severity : "neanalizat"] += 1;
  }
  return counts;
}

export interface CommandCenterSummary {
  total: number;
  open: number;
  /** analizate, așteaptă aprobarea managerului */
  awaitingDecision: number;
  /** raportate, încă fără analiză */
  awaitingTriage: number;
  /** aprobate sau în lucru */
  inProgress: number;
  resolved: number;
  /** deschise cu severitate critică */
  openCritical: number;
  /** media raportat → aprobat, ms (incidentele aprobate, raportate în ultimele 24 h) */
  avgTimeToApproval: number | null;
  /** media raportat → rezolvat, ms (incidentele rezolvate, raportate în ultimele 24 h) */
  avgTimeToResolution: number | null;
  /** cel mai vechi incident care așteaptă decizia, ms de la raportare */
  oldestAwaitingDecision: number | null;
  teamsTotal: number;
  teamsBusy: number;
  teamsFree: number;
}

/** Toți indicatorii pentru banda de KPI. Sigur pentru liste goale. */
export function summarize(incidents: readonly Incident[], teams: readonly Team[], now: number, events: readonly CrewEvent[] = []): CommandCenterSummary {
  const byStatus = countByStatus(incidents);
  // Doar ultimele 24 h: un incident vechi închis azi ar strica media zilei.
  const recent = incidents.filter((incident) => {
    const age = elapsedSinceReport(incident, now);
    return age !== null && age <= AVERAGE_WINDOW_MS;
  });
  const durations = recent.map(incidentDurations);
  const busy = busyTeamIds(incidents, events);
  const teamsBusy = teams.filter((team) => busy.has(team.id)).length;

  let oldestAwaitingDecision: number | null = null;
  for (const incident of incidents) {
    if (incident.status !== "analizat") continue;
    const waited = elapsedSinceReport(incident, now);
    if (waited !== null && (oldestAwaitingDecision === null || waited > oldestAwaitingDecision)) {
      oldestAwaitingDecision = waited;
    }
  }

  return {
    total: incidents.length,
    open: incidents.length - byStatus.rezolvat,
    awaitingDecision: byStatus.analizat,
    awaitingTriage: byStatus.raportat,
    inProgress: byStatus.aprobat + byStatus.in_lucru,
    resolved: byStatus.rezolvat,
    openCritical: countOpenBySeverity(incidents).critica,
    avgTimeToApproval: average(durations.map((d) => d.toApproval)),
    avgTimeToResolution: average(durations.map((d) => d.toResolution)),
    oldestAwaitingDecision,
    teamsTotal: teams.length,
    teamsBusy,
    teamsFree: teams.length - teamsBusy,
  };
}

// ---------------------------------------------------------------------------
// Echipe
// ---------------------------------------------------------------------------

export interface TeamWorkload {
  team: Team;
  busy: boolean;
  /** incidentele aprobate sau în lucru ale echipei, cele mai noi primele */
  activeIncidentIds: string[];
}

/** Starea fiecărei echipe, în ordinea primită. Cu jurnalul, și sprijinul trimis e ocupat. */
export function teamWorkload(teams: readonly Team[], incidents: readonly Incident[], events: readonly CrewEvent[] = []): TeamWorkload[] {
  const log = eventsByIncident(events);
  const busy = busyTeamIds(incidents, events);
  const active = new Map<string, Incident[]>();
  for (const incident of incidents) {
    if (!isActive(incident)) continue;
    for (const teamId of new Set([incident.teamId, ...crewsOf(incident, log.get(incident.id)).map((crew) => crew.teamId)])) {
      if (teamId) active.set(teamId, [...(active.get(teamId) ?? []), incident]);
    }
  }
  return teams.map((team) => {
    const list = (active.get(team.id) ?? []).sort(byNewest);
    return { team, busy: busy.has(team.id), activeIncidentIds: list.map((incident) => incident.id) };
  });
}

/** Echipele grupate pe departament (doar departamentele care au echipe). */
export function teamsByDepartment(teams: readonly Team[]): Map<DepartmentId, Team[]> {
  const groups = new Map<DepartmentId, Team[]>();
  for (const team of teams) {
    const list = groups.get(team.departmentId) ?? [];
    list.push(team);
    groups.set(team.departmentId, list);
  }
  return groups;
}

/** Distanța dintre centrele a două zone, în unitățile hărții; `null` dacă o zonă lipsește. */
export function zoneDistance(zones: readonly Zone[], fromZoneId: string, toZoneId: string): number | null {
  const from = zones.find((zone) => zone.id === fromZoneId);
  const to = zones.find((zone) => zone.id === toZoneId);
  if (!from || !to) return null;
  return Math.hypot(from.x - to.x, from.y - to.y);
}

export interface TeamCandidate {
  team: Team;
  /** are alt incident aprobat sau în lucru */
  busy: boolean;
  /** distanța până la zona incidentului, în unitățile hărții; `null` dacă o zonă lipsește */
  distance: number | null;
  /** face parte din departamentul propus de analiza AI */
  inDepartment: boolean;
}

/**
 * Toate echipele, ordonate pentru alocarea la un incident: întâi departamentul propus de AI,
 * apoi echipele libere, apoi cele mai apropiate (distanță necunoscută la final), apoi ordinea
 * din `teams`. Echipa deja alocată incidentului nu contează ca ocupată pentru el.
 * Fără analiză AI, niciun candidat nu e `inDepartment`.
 */
export function rankTeams(
  incident: Incident,
  teams: readonly Team[],
  zones: readonly Zone[],
  incidents: readonly Incident[],
  events: readonly CrewEvent[] = [],
): TeamCandidate[] {
  const department = incident.triage?.departmentId ?? null;
  const busy = busyTeamIds(incidents.filter((other) => other.id !== incident.id), events);
  return teams
    .map((team, index) => ({
      index,
      candidate: {
        team,
        busy: busy.has(team.id),
        distance: zoneDistance(zones, team.zoneId, incident.zoneId),
        inDepartment: department !== null && team.departmentId === department,
      },
    }))
    .sort(
      ({ candidate: a, index: ia }, { candidate: b, index: ib }) =>
        Number(b.inDepartment) - Number(a.inDepartment) ||
        Number(a.busy) - Number(b.busy) ||
        (a.distance ?? Infinity) - (b.distance ?? Infinity) ||
        ia - ib,
    )
    .map(({ candidate }) => candidate);
}

export interface TeamRecommendation {
  teamId: string;
  /** distanța până la zona incidentului, `null` dacă nu se poate calcula */
  distance: number | null;
  busy: boolean;
  reason: "cea_mai_apropiata_libera" | "cea_mai_apropiata_ocupata";
}

/**
 * Echipa recomandată pentru un incident analizat: primul candidat din `rankTeams`, dacă e din
 * departamentul propus de AI. `null` dacă incidentul nu are analiză sau departamentul nu are echipe.
 */
export function recommendTeam(
  incident: Incident,
  teams: readonly Team[],
  zones: readonly Zone[],
  incidents: readonly Incident[],
  events: readonly CrewEvent[] = [],
): TeamRecommendation | null {
  if (!incident.triage) return null;
  const best = rankTeams(incident, teams, zones, incidents, events)[0];
  if (!best?.inDepartment) return null;
  return {
    teamId: best.team.id,
    distance: best.distance,
    busy: best.busy,
    reason: best.busy ? "cea_mai_apropiata_ocupata" : "cea_mai_apropiata_libera",
  };
}

// ---------------------------------------------------------------------------
// Ordonare, filtre, activitate
// ---------------------------------------------------------------------------

function byNewest(a: Incident, b: Incident): number {
  return (reportedAt(b) ?? -Infinity) - (reportedAt(a) ?? -Infinity);
}

/**
 * Ordinea din Centrul de comandă: așteaptă decizia → rapoarte noi → în intervenție → rezolvate;
 * în fiecare grup, severitatea mai mare primele, apoi cele mai noi. Incidentele fără timp
 * valid ajung la finalul grupului. Comparator stabil, folosibil cu `Array.prototype.sort`.
 */
export function comparePriority(a: Incident, b: Incident): number {
  const severity = (incident: Incident) =>
    incident.triage ? SEVERITY_RANK[incident.triage.severity] : UNKNOWN_SEVERITY_RANK;
  return STATUS_GROUP[a.status] - STATUS_GROUP[b.status] || severity(a) - severity(b) || byNewest(a, b);
}

/** Copie ordonată după `comparePriority`; nu modifică lista primită. */
export function sortByPriority(incidents: readonly Incident[]): Incident[] {
  return [...incidents].sort(comparePriority);
}

export type IncidentFilter = "deschise" | "decizie" | "noi" | "in_lucru" | "rezolvate";

const FILTER_STATUSES: Record<IncidentFilter, readonly IncidentStatus[]> = {
  deschise: ["analizat", "raportat", ...ACTIVE_STATUSES],
  decizie: ["analizat"],
  noi: ["raportat"],
  in_lucru: ACTIVE_STATUSES,
  rezolvate: ["rezolvat"],
};

/** Incidentele care corespund filtrului, în ordinea primită. */
export function filterIncidents(incidents: readonly Incident[], filter: IncidentFilter): Incident[] {
  const statuses = FILTER_STATUSES[filter];
  return incidents.filter((incident) => statuses.includes(incident.status));
}

/** Numărul de incidente pentru fiecare filtru (pentru etichetele filtrelor). */
export function countByFilter(incidents: readonly Incident[]): Record<IncidentFilter, number> {
  const byStatus = countByStatus(incidents);
  return {
    deschise: incidents.length - byStatus.rezolvat,
    decizie: byStatus.analizat,
    noi: byStatus.raportat,
    in_lucru: byStatus.aprobat + byStatus.in_lucru,
    rezolvate: byStatus.rezolvat,
  };
}

export interface ActivityEntry {
  incidentId: string;
  status: IncidentStatus;
  at: number;
  actor: string;
}

/** Ultimele `limit` evenimente din istoricul tuturor incidentelor, cele mai noi primele. */
export function recentActivity(incidents: readonly Incident[], limit: number): ActivityEntry[] {
  if (limit <= 0) return [];
  const entries: ActivityEntry[] = [];
  for (const incident of incidents) {
    for (const entry of incident.history ?? []) {
      const at = parseTime(entry.at);
      if (at === null) continue;
      entries.push({ incidentId: incident.id, status: entry.status, at, actor: entry.actor });
    }
  }
  return entries.sort((a, b) => b.at - a.at).slice(0, limit);
}
