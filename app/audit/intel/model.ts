import { DEPARTMENTS, TEAMS, ZONES } from "@/lib/mock-data";
import type { DepartmentId, Severity } from "@/lib/types";
import {
  CATEGORIES,
  SEVERITY_ORDER,
  dayKeyOf,
  type CategoryId,
  type DayKey,
  type HistoryRecord,
  type SeverityCounts,
  type TimelineItem,
} from "../history-model";
import { AUDIT_CONFIG } from "./config";

// Centrul de analiză operațională: calcule pure peste fișele construite de `history-model.ts`
// (care citesc doar tabelele `incidents` și `incident_events` din Supabase). Nicio valoare inventată:
// ce nu se poate măsura rămâne `null` și interfața o arată ca „nemăsurabil”.

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

// ---------------------------------------------------------------------------
// Ziua operațională (ex. 06:00 → 06:00, ora festivalului)
// ---------------------------------------------------------------------------

const LOCAL_PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: AUDIT_CONFIG.timeZone,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

function localParts(ms: number) {
  const parts = Object.fromEntries(LOCAL_PARTS.formatToParts(ms).map((part) => [part.type, Number(part.value)]));
  return parts as { year: number; month: number; day: number; hour: number; minute: number };
}

/** Ziua operațională a unui moment: ce s-a întâmplat înainte de ora de start aparține zilei precedente. */
export function operationalDayOf(ms: number | null, startHour: number = AUDIT_CONFIG.dayStartHour): DayKey | null {
  if (ms === null || !Number.isFinite(ms)) return null;
  // Ora locală minus ora de start, citită în fusul festivalului. La schimbarea orei (o noapte pe an) poate
  // diferi cu cel mult o oră, ceea ce nu afectează o zi care începe dimineața.
  return dayKeyOf(ms - startHour * HOUR_MS);
}

/** Indexul orei în ziua operațională: 0 = ora de start, 23 = ultima oră înainte de startul zilei următoare. */
export function operationalHourIndex(ms: number, startHour: number = AUDIT_CONFIG.dayStartHour) {
  return (localParts(ms).hour - startHour + 24) % 24;
}

export function hourLabel(index: number, startHour: number = AUDIT_CONFIG.dayStartHour) {
  return `${String((index + startHour) % 24).padStart(2, "0")}:00`;
}

/** Momentul (UTC) la care ora locală a festivalului este `hour:00` în ziua `day`. */
export function zonedTime(day: DayKey, hour: number): number {
  const [year, month, date] = day.split("-").map(Number);
  let guess = Date.UTC(year, month - 1, date, hour);
  for (let i = 0; i < 3; i++) {
    const parts = localParts(guess);
    const shown = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
    const wanted = Date.UTC(year, month - 1, date, hour);
    if (shown === wanted) break;
    guess += wanted - shown;
  }
  return guess;
}

/** Intervalul [start, end) al unei zile operaționale. */
export function dayWindow(day: DayKey, startHour: number = AUDIT_CONFIG.dayStartHour) {
  const start = zonedTime(day, startHour);
  const next = new Date(Date.parse(`${day}T12:00:00Z`) + DAY_MS).toISOString().slice(0, 10);
  return { start, end: zonedTime(next, startHour) };
}

export function previousDay(day: DayKey): DayKey {
  return new Date(Date.parse(`${day}T12:00:00Z`) - DAY_MS).toISOString().slice(0, 10);
}

/** Zilele operaționale cu cel puțin un incident raportat, cele mai noi primele. */
export function operationalDays(records: readonly HistoryRecord[]): DayKey[] {
  const days = new Set<DayKey>();
  for (const record of records) {
    const day = operationalDayOf(record.reportedAt);
    if (day) days.add(day);
  }
  return [...days].sort().reverse();
}

// ---------------------------------------------------------------------------
// Filtre
// ---------------------------------------------------------------------------

export interface IntelFilters {
  day: DayKey;
  /** index de oră operațională, inclusiv */
  fromHour: number;
  /** index de oră operațională, exclusiv (24 = toată ziua) */
  toHour: number;
  department: DepartmentId | "all";
  severity: Severity | "all";
  zone: string | "all";
}

export function defaultFilters(day: DayKey): IntelFilters {
  return { day, fromHour: 0, toHour: 24, department: "all", severity: "all", zone: "all" };
}

/** Filtrele fără zi: aceleași condiții, aplicate și zilei precedente pentru comparație. */
function matchesScope(record: HistoryRecord, filters: IntelFilters) {
  if (filters.department !== "all" && record.departmentId !== filters.department) return false;
  if (filters.severity !== "all" && record.severity !== filters.severity) return false;
  if (filters.zone !== "all" && record.incident.zoneId !== filters.zone) return false;
  if (record.reportedAt === null) return false;
  const hour = operationalHourIndex(record.reportedAt);
  return hour >= filters.fromHour && hour < filters.toHour;
}

export function selectRecords(records: readonly HistoryRecord[], filters: IntelFilters, day: DayKey = filters.day) {
  return records.filter((record) => operationalDayOf(record.reportedAt) === day && matchesScope(record, filters));
}

// ---------------------------------------------------------------------------
// Indicatori
// ---------------------------------------------------------------------------

export interface Avg {
  ms: number | null;
  /** câte valori măsurabile au intrat în medie */
  n: number;
}

function avg(values: readonly (number | null)[]): Avg {
  const valid = values.filter((value): value is number => value !== null && Number.isFinite(value) && value >= 0);
  return { ms: valid.length ? valid.reduce((sum, value) => sum + value, 0) / valid.length : null, n: valid.length };
}

export interface Overview {
  total: number;
  critical: number;
  high: number;
  resolved: number;
  open: number;
  /** raportat → intervenție începută (în lucru) */
  response: Avg;
  /** raportat → rezolvat */
  resolution: Avg;
  /** echipe care au lucrat efectiv (alocată + întăriri care au preluat) */
  interventions: number;
}

export function overviewOf(records: readonly HistoryRecord[]): Overview {
  return {
    total: records.length,
    critical: records.filter((record) => record.severity === "critica").length,
    high: records.filter((record) => record.severity === "ridicata").length,
    resolved: records.filter((record) => record.resolved).length,
    open: records.filter((record) => !record.resolved).length,
    response: avg(records.map((record) => record.responseMs)),
    resolution: avg(records.map((record) => record.resolutionMs)),
    interventions: records.reduce((sum, record) => sum + record.interventions.length, 0),
  };
}

export type OverviewKey = keyof Overview;

export interface Comparison {
  /** diferența absolută față de ziua precedentă; `null` = nu există o comparație validă */
  delta: number | null;
  previous: number | null;
}

/**
 * Comparație cu ziua precedentă, doar când ambele zile au suficiente date. Pentru medii contează
 * numărul de măsurători, pentru numărători, numărul de incidente din fiecare zi.
 */
export function compareOverview(current: Overview, previous: Overview | null, min: number = AUDIT_CONFIG.minComparable) {
  const result = {} as Record<OverviewKey, Comparison>;
  const counts: OverviewKey[] = ["total", "critical", "high", "resolved", "open", "interventions"];
  for (const key of counts) {
    const valid = previous !== null && current.total >= min && previous.total >= min;
    const prev = previous ? (previous[key] as number) : null;
    result[key] = { delta: valid ? (current[key] as number) - (prev as number) : null, previous: valid ? prev : null };
  }
  for (const key of ["response", "resolution"] as const) {
    const a = current[key];
    const b = previous?.[key];
    const valid = b !== undefined && a.ms !== null && b.ms !== null && a.n >= min && b.n >= min;
    result[key] = { delta: valid ? (a.ms as number) - (b!.ms as number) : null, previous: valid ? b!.ms : null };
  }
  return result;
}

// ---------------------------------------------------------------------------
// Evoluție în timp și distribuții
// ---------------------------------------------------------------------------

export type SeriesMode = "total" | "severity" | "category" | "critical";

export interface Series {
  id: string;
  label: string;
  values: number[];
}

export function emptySeverity(): SeverityCounts {
  return { critica: 0, ridicata: 0, medie: 0, scazuta: 0, none: 0 };
}

export function hourlySeries(records: readonly HistoryRecord[], mode: SeriesMode, labels: Record<string, string>): Series[] {
  const bucket = () => Array.from({ length: 24 }, () => 0);
  const hourOf = (record: HistoryRecord) => operationalHourIndex(record.reportedAt as number);
  const withTime = records.filter((record) => record.reportedAt !== null);
  if (mode === "total") {
    const values = bucket();
    for (const record of withTime) values[hourOf(record)] += 1;
    return [{ id: "total", label: "Incidente", values }];
  }
  if (mode === "critical") {
    const values = bucket();
    for (const record of withTime) if (record.severity === "critica") values[hourOf(record)] += 1;
    return [{ id: "critica", label: labels.critica ?? "Critice", values }];
  }
  if (mode === "severity") {
    return SEVERITY_ORDER.map((severity) => {
      const values = bucket();
      for (const record of withTime) if (record.severity === severity) values[hourOf(record)] += 1;
      return { id: severity, label: labels[severity] ?? severity, values };
    }).filter((series) => series.values.some(Boolean));
  }
  const byCategory = new Map<string, number[]>();
  for (const record of withTime) {
    const id = record.category.id ?? "none";
    const values = byCategory.get(id) ?? bucket();
    values[hourOf(record)] += 1;
    byCategory.set(id, values);
  }
  return [...byCategory.entries()]
    .sort((a, b) => sum(b[1]) - sum(a[1]))
    .map(([id, values]) => ({ id, label: labels[id] ?? id, values }));
}

function sum(values: readonly number[]) {
  return values.reduce((total, value) => total + value, 0);
}

export interface CountRow<T extends string> {
  id: T;
  count: number;
  severity: SeverityCounts;
}

/** Categoriile din taxonomia aplicației (`CATEGORIES`), plus incidentele neclasificate. */
export function categoryDistribution(records: readonly HistoryRecord[]): CountRow<CategoryId | "none">[] {
  const rows = new Map<CategoryId | "none", CountRow<CategoryId | "none">>();
  for (const category of CATEGORIES) rows.set(category.id, { id: category.id, count: 0, severity: emptySeverity() });
  rows.set("none", { id: "none", count: 0, severity: emptySeverity() });
  for (const record of records) {
    const row = rows.get(record.category.id ?? "none")!;
    row.count += 1;
    row.severity[record.severity ?? "none"] += 1;
  }
  return [...rows.values()].filter((row) => row.count > 0).sort((a, b) => b.count - a.count);
}

/** Departamentele reale (`DEPARTMENTS`), după departamentul stabilit la analiză. */
export function departmentDistribution(records: readonly HistoryRecord[]): CountRow<DepartmentId | "none">[] {
  const rows = new Map<DepartmentId | "none", CountRow<DepartmentId | "none">>();
  for (const department of DEPARTMENTS) rows.set(department.id, { id: department.id, count: 0, severity: emptySeverity() });
  rows.set("none", { id: "none", count: 0, severity: emptySeverity() });
  for (const record of records) {
    const row = rows.get(record.departmentId ?? "none")!;
    row.count += 1;
    row.severity[record.severity ?? "none"] += 1;
  }
  return [...rows.values()].filter((row) => row.count > 0).sort((a, b) => b.count - a.count);
}

export function severityCounts(records: readonly HistoryRecord[]): SeverityCounts {
  const counts = emptySeverity();
  for (const record of records) counts[record.severity ?? "none"] += 1;
  return counts;
}

// ---------------------------------------------------------------------------
// Performanța echipelor
// ---------------------------------------------------------------------------

export interface TeamStats {
  teamId: string;
  departmentId: DepartmentId;
  /** incidente la care echipa a fost notificată */
  pinged: number;
  /** intervenții efective (alocată sau întărire care a preluat) */
  interventions: number;
  /** incidente alocate echipei */
  handled: number;
  resolved: number;
  /** cereri de întăriri trimise de echipă */
  escalated: number;
  /** răspunsuri „Nu pot” / „Ocupat” */
  declined: number;
  /** notificări fără niciun răspuns, confirmare sau preluare de la echipă */
  unanswered: number;
  /** aprobat (echipa trimisă) → echipa a confirmat sosirea */
  arrival: Avg;
  /** raportat → rezolvat, la incidentele alocate */
  resolution: Avg;
  /** rezolvate / alocate; `null` fără incidente alocate */
  completion: number | null;
  /** câte incidente alocate erau critice sau ridicate: contextul timpilor */
  severe: number;
}

const TEAM_REPLIES = new Set(["response", "claim", "ack", "arrival"]);

function teamItems(record: HistoryRecord, teamId: string) {
  return record.timeline.filter((item) => item.teamId === teamId);
}

export function teamStats(records: readonly HistoryRecord[]): TeamStats[] {
  return TEAMS.map((team) => {
    const handled = records.filter((record) => record.incident.teamId === team.id);
    let pinged = 0;
    let escalated = 0;
    let declined = 0;
    let unanswered = 0;
    let interventions = 0;
    for (const record of records) {
      const items = teamItems(record, team.id);
      const wasPinged = items.some((item) => item.kind === "ping");
      if (wasPinged) pinged += 1;
      escalated += items.filter((item) => item.kind === "response" && item.answer === "INTARIRI").length;
      declined += items.filter((item) => item.kind === "response" && (item.answer === "NU_POT" || item.answer === "OCUPAT")).length;
      if (wasPinged && !items.some((item) => TEAM_REPLIES.has(item.kind)) && record.incident.teamId !== team.id) unanswered += 1;
      interventions += record.interventions.filter((intervention) => intervention.teamId === team.id).length;
    }
    const resolved = handled.filter((record) => record.resolved).length;
    return {
      teamId: team.id,
      departmentId: team.departmentId,
      pinged,
      interventions,
      handled: handled.length,
      resolved,
      escalated,
      declined,
      unanswered,
      arrival: avg(handled.map((record) => record.travelMs)),
      resolution: avg(handled.map((record) => record.resolutionMs)),
      completion: handled.length ? resolved / handled.length : null,
      severe: handled.filter((record) => record.severity === "critica" || record.severity === "ridicata").length,
    };
  });
}

export interface DepartmentStats {
  departmentId: DepartmentId;
  teams: number;
  interventions: number;
  handled: number;
  resolved: number;
  escalated: number;
  declined: number;
  /** raportat → în lucru, la incidentele departamentului */
  response: Avg;
  resolution: Avg;
}

export function departmentStats(records: readonly HistoryRecord[], teams: readonly TeamStats[]): DepartmentStats[] {
  return DEPARTMENTS.map((department) => {
    const own = teams.filter((team) => team.departmentId === department.id);
    const scoped = records.filter((record) => record.departmentId === department.id);
    return {
      departmentId: department.id,
      teams: own.length,
      interventions: own.reduce((total, team) => total + team.interventions, 0),
      handled: own.reduce((total, team) => total + team.handled, 0),
      resolved: own.reduce((total, team) => total + team.resolved, 0),
      escalated: own.reduce((total, team) => total + team.escalated, 0),
      declined: own.reduce((total, team) => total + team.declined, 0),
      response: avg(scoped.map((record) => record.responseMs)),
      resolution: avg(scoped.map((record) => record.resolutionMs)),
    };
  });
}

/** Intervențiile fiecărui departament, pe zilele operaționale (ultimele `limit`). */
export function departmentTrend(records: readonly HistoryRecord[], days: readonly DayKey[], limit = 5) {
  const chosen = [...days].slice(0, limit).reverse();
  const teamDepartment = new Map(TEAMS.map((team) => [team.id, team.departmentId]));
  const rows = DEPARTMENTS.map((department) => ({
    id: department.id,
    values: chosen.map(
      (day) =>
        records
          .filter((record) => operationalDayOf(record.reportedAt) === day)
          .flatMap((record) => record.interventions)
          .filter((intervention) => teamDepartment.get(intervention.teamId) === department.id).length,
    ),
  }));
  return { days: chosen, rows: rows.filter((row) => row.values.some(Boolean)) };
}

// ---------------------------------------------------------------------------
// Riscul pe zone
// ---------------------------------------------------------------------------

export type RiskLevel = "none" | "low" | "moderate" | "high" | "critical";

export const RISK_WEIGHTS: Record<Severity | "none", number> = { critica: 4, ridicata: 2.5, medie: 1, scazuta: 0.5, none: 1 };

export interface ZoneRisk {
  zoneId: string;
  count: number;
  severity: SeverityCounts;
  categories: { id: CategoryId | "none"; count: number }[];
  /** incidente de mulțime / acces (aglomerație, presiune, blocaje, intrări) */
  crowd: number;
  response: Avg;
  /** categorii care apar de cel puțin două ori în zonă */
  repeated: (CategoryId | "none")[];
  hourly: number[];
  score: number;
  level: RiskLevel;
}

const CROWD_CATEGORIES = new Set<string>(["crowd", "access"]);

export function riskLevel(score: number): RiskLevel {
  if (score <= 0) return "none";
  if (score <= 3) return "low";
  if (score <= 7) return "moderate";
  if (score <= 12) return "high";
  return "critical";
}

/**
 * Scorul de risc al unei zone, transparent: suma ponderilor gravității (critică 4, ridicată 2,5, medie 1,
 * scăzută 0,5, neanalizat 1) + 1 pentru fiecare incident de mulțime + 1 pentru fiecare categorie repetată
 * + 2 dacă răspunsul mediu (măsurat la cel puțin 2 incidente) depășește pragul de răspuns lent.
 */
export function zoneRisk(records: readonly HistoryRecord[]): { zones: ZoneRisk[]; unknown: HistoryRecord[] } {
  const known = new Set(ZONES.map((zone) => zone.id));
  const zones = ZONES.map((zone) => {
    const own = records.filter((record) => record.incident.zoneId === zone.id);
    const severity = severityCounts(own);
    const categoryCounts = new Map<CategoryId | "none", number>();
    for (const record of own) {
      const id = record.category.id ?? "none";
      categoryCounts.set(id, (categoryCounts.get(id) ?? 0) + 1);
    }
    const categories = [...categoryCounts.entries()].map(([id, count]) => ({ id, count })).sort((a, b) => b.count - a.count);
    const crowd = own.filter((record) => record.category.id && CROWD_CATEGORIES.has(record.category.id)).length;
    const response = avg(own.map((record) => record.responseMs));
    const repeated = categories.filter((category) => category.count >= 2 && category.id !== "none").map((category) => category.id);
    const hourly = Array.from({ length: 24 }, () => 0);
    for (const record of own) if (record.reportedAt !== null) hourly[operationalHourIndex(record.reportedAt)] += 1;
    const slow = response.ms !== null && response.n >= 2 && response.ms > AUDIT_CONFIG.slowResponseMs;
    const weighted = (Object.keys(RISK_WEIGHTS) as (Severity | "none")[]).reduce((total, key) => total + severity[key] * RISK_WEIGHTS[key], 0);
    const score = Math.round((weighted + crowd + repeated.length + (slow ? 2 : 0)) * 10) / 10;
    return { zoneId: zone.id, count: own.length, severity, categories, crowd, response, repeated, hourly, score, level: riskLevel(score) };
  });
  return {
    zones: zones.sort((a, b) => b.score - a.score || b.count - a.count),
    unknown: records.filter((record) => !known.has(record.incident.zoneId)),
  };
}

// ---------------------------------------------------------------------------
// Cronologia festivalului
// ---------------------------------------------------------------------------

export interface FestivalEvent {
  item: TimelineItem;
  record: HistoryRecord;
}

export interface TimelineFilters {
  incidentId: string | "all";
  kinds: readonly string[] | null;
}

/** Toți pașii din ziua operațională (cu oră validă), în ordine cronologică. Fără pași inventați. */
export function festivalTimeline(
  records: readonly HistoryRecord[],
  filters: IntelFilters,
  extra: TimelineFilters,
): FestivalEvent[] {
  const { start, end } = dayWindow(filters.day);
  const list: FestivalEvent[] = [];
  for (const record of records) {
    if (filters.department !== "all" && record.departmentId !== filters.department) continue;
    if (filters.severity !== "all" && record.severity !== filters.severity) continue;
    if (filters.zone !== "all" && record.incident.zoneId !== filters.zone) continue;
    if (extra.incidentId !== "all" && record.incident.id !== extra.incidentId) continue;
    for (const item of record.timeline) {
      if (item.ms === null || item.ms < start || item.ms >= end) continue;
      const hour = operationalHourIndex(item.ms);
      if (hour < filters.fromHour || hour >= filters.toHour) continue;
      if (extra.kinds && !extra.kinds.includes(item.kind)) continue;
      list.push({ item, record });
    }
  }
  return list.sort((a, b) => (a.item.ms as number) - (b.item.ms as number) || a.item.key.localeCompare(b.item.key));
}

// ---------------------------------------------------------------------------
// Raportul zilnic complet (folosit de pagini, export și AI)
// ---------------------------------------------------------------------------

export interface AuditReport {
  festival: { id: string; name: string; timeZone: string; dayStartHour: number };
  day: DayKey;
  window: { start: number; end: number };
  /** ziua s-a încheiat: raportul e final; altfel e provizoriu (se actualizează cu datele noi) */
  final: boolean;
  generatedAt: number;
  filters: IntelFilters;
  records: HistoryRecord[];
  overview: Overview;
  previous: Overview | null;
  comparison: Record<OverviewKey, Comparison>;
  severity: SeverityCounts;
  categories: CountRow<CategoryId | "none">[];
  departments: CountRow<DepartmentId | "none">[];
  teams: TeamStats[];
  departmentPerformance: DepartmentStats[];
  zones: ZoneRisk[];
  unknownZone: HistoryRecord[];
  timeline: FestivalEvent[];
}

export function buildAuditReport(all: readonly HistoryRecord[], filters: IntelFilters, now: number): AuditReport {
  const records = selectRecords(all, filters);
  const prevRecords = selectRecords(all, filters, previousDay(filters.day));
  const overview = overviewOf(records);
  const previous = prevRecords.length ? overviewOf(prevRecords) : null;
  const teams = teamStats(records);
  const risk = zoneRisk(records);
  const window = dayWindow(filters.day);
  return {
    festival: {
      id: AUDIT_CONFIG.festivalId,
      name: AUDIT_CONFIG.festivalName,
      timeZone: AUDIT_CONFIG.timeZone,
      dayStartHour: AUDIT_CONFIG.dayStartHour,
    },
    day: filters.day,
    window,
    final: now >= window.end,
    generatedAt: now,
    filters,
    records,
    overview,
    previous,
    comparison: compareOverview(overview, previous),
    severity: severityCounts(records),
    categories: categoryDistribution(records),
    departments: departmentDistribution(records),
    teams,
    departmentPerformance: departmentStats(records, teams),
    zones: risk.zones,
    unknownZone: risk.unknown,
    timeline: festivalTimeline(all, filters, { incidentId: "all", kinds: null }),
  };
}

/** Rezumatul unei zile pentru arhivă: aceleași calcule, fără filtre. */
export function archiveRows(all: readonly HistoryRecord[], days: readonly DayKey[], now: number) {
  return days.map((day) => {
    const report = buildAuditReport(all, defaultFilters(day), now);
    const top = report.zones.find((zone) => zone.count > 0) ?? null;
    return { day, final: report.final, overview: report.overview, topZone: top ? top.zoneId : null };
  });
}
