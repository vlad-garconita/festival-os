/**
 * Istoricul operațional: calcule pure peste datele existente.
 *
 * Surse (singurele): incidentele din `useIncidents()` (tabela `incidents`, cu `history` scris de trigger)
 * și jurnalul din `useOpsEvents()` (tabela `incident_events`). Nimic nu se inventează: un câmp care
 * lipsește rămâne `null`, iar interfața îl arată ca indisponibil.
 *
 * Fișierul importă doar tipuri și funcții pure, ca să poată fi testat cu `node --test`
 * (vezi `history-model.test.mjs`). Etichetele (nume de zone, echipe) le pune interfața.
 */
import type { OpsEvent } from "@/lib/field/events";
import type { DepartmentId, Incident, IncidentStatus, Severity } from "@/lib/types";
import { average, parseTime, statusReachedAt } from "../command-center/metrics";

// ---------------------------------------------------------------------------
// Zile în fusul orar al festivalului
// ---------------------------------------------------------------------------

/** Același fus ca `formatTime` din `lib/labels.ts`. */
export const FESTIVAL_TIME_ZONE = "Europe/Bucharest";

/** Ziua calendaristică în fusul festivalului, „AAAA-LL-ZZ”. Se compară corect ca text. */
export type DayKey = string;

const DAY_PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: FESTIVAL_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function dayKeyOf(ms: number | null): DayKey | null {
  if (ms === null || !Number.isFinite(ms)) return null;
  const parts = Object.fromEntries(DAY_PARTS.formatToParts(ms).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

// ---------------------------------------------------------------------------
// Clasificare
// ---------------------------------------------------------------------------

export const CATEGORIES = [
  {
    id: "medical",
    label: "Medical",
    subcategories: [
      { id: "fainting", label: "Leșin" },
      { id: "injury", label: "Accidentare" },
      { id: "dehydration", label: "Deshidratare" },
    ],
  },
  {
    id: "security",
    label: "Securitate",
    subcategories: [
      { id: "conflict", label: "Conflict" },
      { id: "aggressive_behaviour", label: "Comportament agresiv" },
      { id: "unauthorized_access", label: "Acces neautorizat" },
    ],
  },
  {
    id: "crowd",
    label: "Managementul mulțimii",
    subcategories: [
      { id: "overcrowding", label: "Supraaglomerare" },
      { id: "crowd_pressure", label: "Presiunea mulțimii" },
      { id: "blockage", label: "Blocaje" },
    ],
  },
  {
    id: "infrastructure",
    label: "Infrastructură",
    subcategories: [
      { id: "equipment_failure", label: "Defecțiuni de echipamente" },
      { id: "electricity", label: "Electricitate" },
      { id: "water", label: "Apă" },
    ],
  },
  {
    id: "logistics",
    label: "Logistică",
    subcategories: [
      { id: "missing_materials", label: "Materiale lipsă" },
      { id: "supply", label: "Probleme de aprovizionare" },
    ],
  },
  {
    id: "technical",
    label: "Tehnic",
    subcategories: [
      { id: "sound", label: "Sunet" },
      { id: "lighting", label: "Lumini" },
      { id: "equipment", label: "Echipamente" },
    ],
  },
  {
    id: "access",
    label: "Acces și bilete",
    subcategories: [
      { id: "entry", label: "Probleme la intrare" },
      { id: "wristbands", label: "Brățări" },
      { id: "tickets", label: "Bilete" },
    ],
  },
  {
    id: "sanitary",
    label: "Sanitar",
    subcategories: [
      { id: "toilets", label: "Toalete" },
      { id: "waste", label: "Gestionarea deșeurilor" },
      { id: "hygiene", label: "Igienă" },
    ],
  },
  {
    id: "staff",
    label: "Personal și HR",
    subcategories: [
      { id: "absent_staff", label: "Personal absent" },
      { id: "shifts", label: "Ture" },
      { id: "coordination", label: "Coordonare" },
    ],
  },
] as const;

export type CategoryId = (typeof CATEGORIES)[number]["id"];

/**
 * Categoriile din formularul Field App (`app/field/report/report-form.tsx`), așa cum ajung în descriere:
 * „titlu [Categorie]: descriere”. Corespondența e 1 la 1; „Vreme” și „Altceva” nu au echivalent.
 * NU e o clasificare validată: o alege raportorul, înainte de analiza AI și de decizia managerului.
 */
const REPORTER_CATEGORY: Record<string, CategoryId | null> = {
  Securitate: "security",
  Medical: "medical",
  Aglomerație: "crowd",
  Tehnic: "technical",
  Infrastructură: "infrastructure",
  Logistică: "logistics",
  "Acces și bilete": "access",
  Curățenie: "sanitary",
  Vreme: null,
  Altceva: null,
};

const REPORTER_CATEGORY_PATTERN = /^[^\n]+? \[([^\]\n]{1,40})\]: /;

export interface CategoryRef {
  /** categoria principală, dacă raportorul a ales una care are echivalent */
  id: CategoryId | null;
  /** textul ales de raportor, exact cum apare în raport (`null` dacă nu a ales) */
  reporterLabel: string | null;
}

export function reporterCategory(description: string): CategoryRef {
  const match = REPORTER_CATEGORY_PATTERN.exec(description);
  const label = match?.[1];
  if (!label || !(label in REPORTER_CATEGORY)) return { id: null, reporterLabel: null };
  return { id: REPORTER_CATEGORY[label], reporterLabel: label };
}

// ---------------------------------------------------------------------------
// Cronologia unificată (incidents.history + incident_events, fără dubluri)
// ---------------------------------------------------------------------------

export type TimelineKind =
  | "report"
  | "status"
  | "resolution"
  | "ai_analysis"
  | "ai_failure"
  | "decision"
  | "ping"
  | "ack"
  | "response"
  /** răspunsul SOSIT: echipa a confirmat că a ajuns la incident */
  | "arrival"
  | "claim"
  | "message"
  | "other";

export type TimelineSource = "incidents.history" | "incident_events";

export interface TimelineItem {
  key: string;
  incidentId: string;
  kind: TimelineKind;
  /** timestampul original, neschimbat */
  at: string | null;
  ms: number | null;
  actor: string | null;
  teamId: string | null;
  /** pentru report / status / resolution */
  status: IncidentStatus | null;
  /** pentru decision (APPROVE, MANUAL_TRIAGE, AUTO_DISPATCH...), și pentru statusurile unite cu o decizie */
  decision: string | null;
  /** pentru response (POT, NU_POT, OCUPAT, INTARIRI) */
  answer: string | null;
  /** pentru ai_analysis: modul și severitatea recomandată de AI (LOW...CRITICAL) */
  aiMode: string | null;
  aiSeverity: string | null;
  /** pentru ping */
  wave: number | null;
  role: string | null;
  automatic: boolean;
  /** text liber din jurnal (mesaj, instrucțiune, motiv, notă) */
  text: string | null;
  /** motivele declarate de cine a decis (ex. dispecerat automat) */
  reasons: string[];
  /** timestampul din jurnal, când evenimentul a fost unit cu o intrare din istoric */
  eventAt: string | null;
  sources: TimelineSource[];
  eventIds: string[];
}

/** Fereastra în care o intrare din istoric și un eveniment din jurnal descriu același moment. */
export const PAIR_WINDOW_MS = 60_000;

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value : null;
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function blankItem(incidentId: string, key: string, kind: TimelineKind, at: string | null): TimelineItem {
  return {
    key,
    incidentId,
    kind,
    at,
    ms: parseTime(at),
    actor: null,
    teamId: null,
    status: null,
    decision: null,
    answer: null,
    aiMode: null,
    aiSeverity: null,
    wave: null,
    role: null,
    automatic: false,
    text: null,
    reasons: [],
    eventAt: null,
    sources: [],
    eventIds: [],
  };
}

function fromEvent(event: OpsEvent): TimelineItem {
  const payload = (event.payload ?? {}) as Record<string, unknown>;
  const base = blankItem(event.incident_id, `event:${event.id}`, "other", event.created_at ?? null);
  const item: TimelineItem = {
    ...base,
    actor: str(event.actor),
    teamId: str(event.team_id),
    sources: ["incident_events"],
    eventIds: [event.id],
  };
  switch (event.kind) {
    case "ai_analysis": {
      const ok = payload.ok === true;
      const analysis = (payload.analysis ?? null) as Record<string, unknown> | null;
      return {
        ...item,
        kind: ok ? "ai_analysis" : "ai_failure",
        aiMode: str(payload.mode),
        aiSeverity: ok ? str(analysis?.severity) : null,
        text: ok ? str(analysis?.solution_summary) : str(payload.reason),
      };
    }
    case "manager_decision":
      return {
        ...item,
        kind: "decision",
        decision: str(payload.decision),
        teamId: str(payload.team_id) ?? item.teamId,
        text: str(payload.instruction),
        reasons: strings(payload.reasons),
        automatic: item.actor?.startsWith("Sistem") ?? false,
      };
    case "ping":
      return {
        ...item,
        kind: "ping",
        wave: typeof payload.wave === "number" && Number.isFinite(payload.wave) ? payload.wave : null,
        role: str(payload.role),
        automatic: payload.auto === true,
        text: str(payload.message),
      };
    case "ack":
      return { ...item, kind: "ack" };
    case "response": {
      const answer = str(payload.answer);
      return { ...item, kind: answer === "SOSIT" ? "arrival" : "response", answer, text: str(payload.note) };
    }
    case "claim":
      return { ...item, kind: "claim" };
    case "message":
      return { ...item, kind: "message", text: str(payload.message) ?? str(payload.text) };
    default:
      return item;
  }
}

/** Ce eveniment din jurnal descrie același pas ca o intrare din `history`. */
function pairsWith(entry: TimelineItem, event: TimelineItem): boolean {
  if (entry.status === "aprobat") {
    return event.kind === "decision" && (event.decision === "APPROVE" || event.decision === "AUTO_DISPATCH");
  }
  if (entry.status === "analizat") {
    const byAI = entry.actor === "AI" || (entry.actor?.startsWith("AI") ?? false);
    return byAI
      ? event.kind === "ai_analysis" && event.aiMode === "INITIAL_TRIAGE"
      : event.kind === "decision" && event.decision === "MANUAL_TRIAGE";
  }
  return false;
}

function compareItems(a: TimelineItem, b: TimelineItem) {
  if (a.ms === null && b.ms === null) return 0;
  if (a.ms === null) return 1;
  if (b.ms === null) return -1;
  return a.ms - b.ms;
}

/**
 * Cronologia completă a unui incident. `events` trebuie să fie deja ale acestui incident și unice după id.
 * O aprobare (sau analiza inițială) apare și în `history`, și ca eveniment în jurnal: devine UN singur pas,
 * cu ora din `history` (scrisă de baza de date) și cu detaliile din jurnal (cine, de ce).
 */
export function buildTimeline(incident: Incident, events: readonly OpsEvent[]): TimelineItem[] {
  const fromHistory = (incident.history ?? []).map((entry, index) => {
    const kind: TimelineKind = entry.status === "raportat" ? "report" : entry.status === "rezolvat" ? "resolution" : "status";
    return {
      ...blankItem(incident.id, `history:${incident.id}:${index}`, kind, entry.at ?? null),
      actor: str(entry.actor),
      status: entry.status,
      teamId: entry.status === "in_lucru" || entry.status === "rezolvat" ? incident.teamId : null,
      sources: ["incidents.history"] as TimelineSource[],
    } satisfies TimelineItem;
  });

  const fromJournal = events.map(fromEvent);
  const paired = new Set<string>();

  const merged = fromHistory.map((entry) => {
    if (entry.ms === null) return entry;
    let best: TimelineItem | null = null;
    for (const event of fromJournal) {
      if (paired.has(event.key) || event.ms === null || !pairsWith(entry, event)) continue;
      const distance = Math.abs(event.ms - entry.ms);
      if (distance > PAIR_WINDOW_MS) continue;
      if (!best || distance < Math.abs((best.ms ?? 0) - entry.ms)) best = event;
    }
    if (!best) return entry;
    paired.add(best.key);
    return {
      ...entry,
      actor: best.actor ?? entry.actor,
      teamId: best.teamId ?? entry.teamId,
      decision: best.decision,
      aiMode: best.aiMode,
      aiSeverity: best.aiSeverity,
      automatic: best.automatic,
      text: best.text,
      reasons: best.reasons,
      eventAt: best.at,
      sources: ["incidents.history", "incident_events"] as TimelineSource[],
      eventIds: best.eventIds,
    };
  });

  // Sortare stabilă: la aceeași oră păstrăm ordinea originală (istoricul, apoi jurnalul).
  return [...merged, ...fromJournal.filter((event) => !paired.has(event.key))].sort(compareItems);
}

// ---------------------------------------------------------------------------
// Fișa de istoric a unui incident
// ---------------------------------------------------------------------------

export interface Intervention {
  teamId: string;
  role: "assigned" | "reinforcement";
  /** când a început efectiv (în lucru / preluare); `null` dacă nu a început sau ora lipsește */
  startedAt: number | null;
  /** primul SOSIT al acestei echipe, cu oră validă; `null` dacă nu a confirmat sosirea */
  arrivedAt: number | null;
}

export interface HistoryRecord {
  incident: Incident;
  /** înregistrare din scenariul demo (`triage.source = "demo"`, din `supabase/seed.sql`) */
  demo: boolean;
  category: CategoryRef;
  departmentId: DepartmentId | null;
  severity: Severity | null;
  reportedAt: number | null;
  triagedAt: number | null;
  approvedAt: number | null;
  startedAt: number | null;
  /** primul SOSIT al echipei alocate (`incident.teamId`), cu oră validă */
  arrivedAt: number | null;
  resolvedAt: number | null;
  reportDay: DayKey | null;
  /** doar statusul real decide: `rezolvat` */
  resolved: boolean;
  /** raportat → aprobat (echipa trimisă) */
  dispatchMs: number | null;
  /** analizat → aprobat (cât a așteptat decizia) */
  decisionMs: number | null;
  /** raportat → în lucru (intervenția a început) */
  responseMs: number | null;
  /** raportat → SOSIT al echipei alocate; `null` fără confirmare de sosire */
  arrivalMs: number | null;
  /** aprobat (echipa trimisă) → SOSIT al echipei alocate: drumul până la incident */
  travelMs: number | null;
  /** raportat → rezolvat */
  resolutionMs: number | null;
  interventions: Intervention[];
  timeline: TimelineItem[];
}

function span(start: number | null, end: number | null): number | null {
  if (start === null || end === null) return null;
  const ms = end - start;
  return ms >= 0 ? ms : null;
}

/** Primul SOSIT cu oră validă al unei echipe. Un SOSIT fără oră nu se folosește în calcule. */
export function firstArrival(timeline: readonly TimelineItem[], teamId: string | null): number | null {
  if (!teamId) return null;
  const times = timeline
    .filter((item) => item.kind === "arrival" && item.teamId === teamId && item.ms !== null)
    .map((item) => item.ms as number);
  return times.length ? Math.min(...times) : null;
}

function interventionsOf(incident: Incident, startedAt: number | null, timeline: TimelineItem[]): Intervention[] {
  const list: Intervention[] = [];
  const started = startedAt !== null || incident.status === "in_lucru" || incident.status === "rezolvat";
  if (incident.teamId && started) {
    list.push({ teamId: incident.teamId, role: "assigned", startedAt, arrivedAt: firstArrival(timeline, incident.teamId) });
  }
  for (const item of timeline) {
    if (item.kind !== "claim" || !item.teamId) continue;
    if (list.some((existing) => existing.teamId === item.teamId)) continue;
    list.push({ teamId: item.teamId, role: "reinforcement", startedAt: item.ms, arrivedAt: firstArrival(timeline, item.teamId) });
  }
  return list;
}

export function buildRecord(incident: Incident, events: readonly OpsEvent[]): HistoryRecord {
  const timeline = buildTimeline(incident, events);
  const reportedAt = statusReachedAt(incident, "raportat");
  const triagedAt = statusReachedAt(incident, "analizat");
  const approvedAt = statusReachedAt(incident, "aprobat");
  const startedAt = statusReachedAt(incident, "in_lucru");
  const resolved = incident.status === "rezolvat";
  const resolvedAt = resolved ? statusReachedAt(incident, "rezolvat") : null;
  const arrivedAt = firstArrival(timeline, incident.teamId);

  return {
    incident,
    demo: incident.triage?.source === "demo",
    category: reporterCategory(incident.description ?? ""),
    departmentId: incident.triage?.departmentId ?? null,
    severity: incident.triage?.severity ?? null,
    reportedAt,
    triagedAt,
    approvedAt,
    startedAt,
    arrivedAt,
    resolvedAt,
    reportDay: dayKeyOf(reportedAt),
    resolved,
    dispatchMs: span(reportedAt, approvedAt),
    decisionMs: span(triagedAt, approvedAt),
    responseMs: span(reportedAt, startedAt),
    arrivalMs: span(reportedAt, arrivedAt),
    travelMs: span(approvedAt, arrivedAt),
    resolutionMs: resolved ? span(reportedAt, resolvedAt) : null,
    interventions: interventionsOf(incident, startedAt, timeline),
    timeline,
  };
}

// ---------------------------------------------------------------------------
// Localizarea pe hartă
// ---------------------------------------------------------------------------

/**
 * Cât de precis știm locul incidentului, din datele salvate:
 * - exact: pinul pus de raportor (`incident.position`, unități de hartă);
 * - zone: doar zona (`zone_id`); pe hartă marcajul e un punct de afișare, nu locul real;
 * - unknown_zone: `zone_id` nu există în planul curent, deci nu are loc pe hartă.
 */
export type MapLocation =
  | { kind: "exact"; zoneId: string; x: number; y: number }
  | { kind: "zone"; zoneId: string }
  | { kind: "unknown_zone"; zoneId: string };

export function mapLocation(incident: Incident, knownZoneIds: ReadonlySet<string>): MapLocation {
  if (!knownZoneIds.has(incident.zoneId)) return { kind: "unknown_zone", zoneId: incident.zoneId };
  const position = incident.position;
  if (position && Number.isFinite(position.x) && Number.isFinite(position.y)) {
    return { kind: "exact", zoneId: incident.zoneId, x: position.x, y: position.y };
  }
  return { kind: "zone", zoneId: incident.zoneId };
}

export interface HistoryData {
  records: HistoryRecord[];
  /** evenimente din jurnal fără incident corespunzător (nu se pot așeza în istoric) */
  orphanEvents: number;
  /** evenimente primite de mai multe ori (același id), păstrate o singură dată */
  duplicateEvents: number;
}

/** Fișele tuturor incidentelor, cele mai noi primele; cele fără oră de raportare la final. */
export function buildHistory(incidents: readonly Incident[], events: readonly OpsEvent[]): HistoryData {
  const unique = new Map<string, OpsEvent>();
  let duplicateEvents = 0;
  for (const event of events) {
    if (unique.has(event.id)) duplicateEvents += 1;
    unique.set(event.id, event);
  }
  const byIncident = new Map<string, OpsEvent[]>();
  for (const event of unique.values()) {
    const list = byIncident.get(event.incident_id);
    if (list) list.push(event);
    else byIncident.set(event.incident_id, [event]);
  }

  const known = new Set(incidents.map((incident) => incident.id));
  let orphanEvents = 0;
  for (const [incidentId, list] of byIncident) if (!known.has(incidentId)) orphanEvents += list.length;

  const records = incidents
    .map((incident) => buildRecord(incident, byIncident.get(incident.id) ?? []))
    .sort((a, b) => {
      if (a.reportedAt === null && b.reportedAt === null) return a.incident.id.localeCompare(b.incident.id);
      if (a.reportedAt === null) return 1;
      if (b.reportedAt === null) return -1;
      return b.reportedAt - a.reportedAt;
    });
  return { records, orphanEvents, duplicateEvents };
}

/** Zilele care au cel puțin un raport, cele mai noi primele. */
export function availableDays(records: readonly HistoryRecord[]): DayKey[] {
  const days = new Set<DayKey>();
  for (const record of records) if (record.reportDay) days.add(record.reportDay);
  return [...days].sort().reverse();
}

// ---------------------------------------------------------------------------
// Filtrele registrului
// ---------------------------------------------------------------------------

/** „none” = valoarea lipsește (incident neclasificat, neanalizat etc.). */
export interface RegisterFilters {
  from: DayKey | "";
  to: DayKey | "";
  category: CategoryId | "none" | "all";
  department: DepartmentId | "none" | "all";
  severity: Severity | "none" | "all";
  status: IncidentStatus | "all";
  query: string;
}

export const EMPTY_FILTERS: RegisterFilters = {
  from: "",
  to: "",
  category: "all",
  department: "all",
  severity: "all",
  status: "all",
  query: "",
};

function matchesValue<T extends string>(value: T | null, filter: T | "none" | "all") {
  if (filter === "all") return true;
  if (filter === "none") return value === null;
  return value === filter;
}

export function matchesFilters(record: HistoryRecord, filters: RegisterFilters): boolean {
  if (filters.from && (!record.reportDay || record.reportDay < filters.from)) return false;
  if (filters.to && (!record.reportDay || record.reportDay > filters.to)) return false;
  if (!matchesValue(record.category.id, filters.category)) return false;
  if (!matchesValue(record.departmentId, filters.department)) return false;
  if (!matchesValue(record.severity, filters.severity)) return false;
  if (filters.status !== "all" && record.incident.status !== filters.status) return false;
  const needle = filters.query.trim().toLowerCase();
  return !needle || record.incident.id.toLowerCase().includes(needle);
}

// ---------------------------------------------------------------------------
// Daily Review
// ---------------------------------------------------------------------------

export const SEVERITY_ORDER: readonly Severity[] = ["critica", "ridicata", "medie", "scazuta"];

export type SeverityCounts = Record<Severity | "none", number>;

function emptySeverityCounts(): SeverityCounts {
  return { critica: 0, ridicata: 0, medie: 0, scazuta: 0, none: 0 };
}

export interface Measured {
  /** media, în ms; `null` dacă nu există nicio valoare măsurabilă */
  averageMs: number | null;
  /** câte incidente au intrat în medie */
  sample: number;
}

function measure(values: readonly (number | null)[]): Measured {
  const valid = values.filter((value): value is number => value !== null);
  return { averageMs: average(valid), sample: valid.length };
}

export interface DailyOverview {
  total: number;
  /** status final `rezolvat` */
  resolved: number;
  /** dintre cele rezolvate: în aceeași zi, mai târziu, fără oră de rezolvare */
  resolvedSameDay: number;
  resolvedLater: number;
  resolvedUnknownTime: number;
  open: number;
  critical: number;
  resolution: Measured;
  /** raport → SOSIT al echipei alocate, doar unde sosirea a fost confirmată */
  arrival: Measured;
  /** echipe care au început efectiv o intervenție în această zi (alocare în lucru sau întărire preluată) */
  interventions: number;
}

export interface CategoryRow {
  id: CategoryId | null;
  count: number;
  severity: SeverityCounts;
}

export interface DepartmentRow {
  id: DepartmentId | null;
  total: number;
  /** cu echipă alocată */
  assigned: number;
  resolved: number;
  open: number;
  response: Measured;
  /** raport → SOSIT al echipei alocate */
  arrival: Measured;
  resolution: Measured;
}

export interface CategoryTrend {
  days: DayKey[];
  rows: { id: CategoryId | null; counts: number[] }[];
}

export type InsightKind =
  | "recurring_type"
  | "problem_zone"
  | "unresolved"
  | "awaiting_decision"
  | "not_analyzed"
  | "slow_decision"
  | "ai_failure"
  | "declined"
  | "reinforcements";

export interface Insight {
  kind: InsightKind;
  /** tipul de incident sau id-ul zonei, după caz */
  subject: string | null;
  incidentIds: string[];
  /** pentru problem_zone: câte sunt critice; pentru slow_decision: cea mai lungă așteptare (ms) */
  value: number | null;
}

export interface DailyReview {
  day: DayKey;
  records: HistoryRecord[];
  /** raportate în zilele anterioare și încă nerezolvate la începutul acestei zile */
  carriedOver: HistoryRecord[];
  overview: DailyOverview;
  categories: CategoryRow[];
  departments: DepartmentRow[];
  trend: CategoryTrend | null;
  timeline: TimelineItem[];
  insights: Insight[];
}

export interface DailyReviewOptions {
  /** termenul de decizie al managerului (`MANAGER_DEADLINE_MS` din `lib/hierarchy.ts`) */
  decisionDeadlineMs: number;
  /** câte zile intră în tendință (inclusiv ziua aleasă) */
  trendDays?: number;
}

function inDay(ms: number | null, day: DayKey) {
  return dayKeyOf(ms) === day;
}

function sortCounts<T extends { id: string | null; count?: number; total?: number }>(rows: T[]) {
  return rows.sort((a, b) => (b.count ?? b.total ?? 0) - (a.count ?? a.total ?? 0) || (a.id === null ? 1 : b.id === null ? -1 : 0));
}

function ids(records: readonly HistoryRecord[]) {
  return records.map((record) => record.incident.id);
}

function insightsFor(
  records: readonly HistoryRecord[],
  dayItems: readonly TimelineItem[],
  options: DailyReviewOptions,
): Insight[] {
  const insights: Insight[] = [];

  // Tipuri care se repetă: aceeași etichetă de analiză (AI sau manager) de cel puțin două ori.
  const byType = new Map<string, { label: string; records: HistoryRecord[] }>();
  for (const record of records) {
    const label = record.incident.triage?.type?.trim();
    if (!label) continue;
    const key = label.toLocaleLowerCase("ro");
    const group = byType.get(key) ?? { label, records: [] };
    group.records.push(record);
    byType.set(key, group);
  }
  for (const group of [...byType.values()].filter((item) => item.records.length >= 2).sort((a, b) => b.records.length - a.records.length)) {
    insights.push({ kind: "recurring_type", subject: group.label, incidentIds: ids(group.records), value: group.records.length });
  }

  // Zone cu probleme: cel puțin două incidente sau un incident critic.
  const byZone = new Map<string, HistoryRecord[]>();
  for (const record of records) byZone.set(record.incident.zoneId, [...(byZone.get(record.incident.zoneId) ?? []), record]);
  for (const [zoneId, list] of [...byZone].sort((a, b) => b[1].length - a[1].length)) {
    const critical = list.filter((record) => record.severity === "critica").length;
    if (list.length >= 2 || critical > 0) insights.push({ kind: "problem_zone", subject: zoneId, incidentIds: ids(list), value: critical });
  }

  const unresolved = records.filter((record) => !record.resolved);
  if (unresolved.length) insights.push({ kind: "unresolved", subject: null, incidentIds: ids(unresolved), value: null });

  const awaiting = records.filter((record) => record.incident.status === "analizat");
  if (awaiting.length) insights.push({ kind: "awaiting_decision", subject: null, incidentIds: ids(awaiting), value: null });

  const notAnalyzed = records.filter((record) => record.incident.status === "raportat");
  if (notAnalyzed.length) insights.push({ kind: "not_analyzed", subject: null, incidentIds: ids(notAnalyzed), value: null });

  const slow = records.filter((record) => record.decisionMs !== null && record.decisionMs > options.decisionDeadlineMs);
  if (slow.length) {
    insights.push({
      kind: "slow_decision",
      subject: null,
      incidentIds: ids(slow),
      value: Math.max(...slow.map((record) => record.decisionMs ?? 0)),
    });
  }

  const unique = (items: readonly TimelineItem[]) => [...new Set(items.map((item) => item.incidentId))];
  const failures = dayItems.filter((item) => item.kind === "ai_failure");
  if (failures.length) insights.push({ kind: "ai_failure", subject: null, incidentIds: unique(failures), value: failures.length });

  const declined = dayItems.filter((item) => item.kind === "response" && (item.answer === "NU_POT" || item.answer === "OCUPAT"));
  if (declined.length) insights.push({ kind: "declined", subject: null, incidentIds: unique(declined), value: declined.length });

  const reinforcements = dayItems.filter((item) => item.kind === "response" && item.answer === "INTARIRI");
  if (reinforcements.length) {
    insights.push({ kind: "reinforcements", subject: null, incidentIds: unique(reinforcements), value: reinforcements.length });
  }

  return insights;
}

export function buildDailyReview(all: readonly HistoryRecord[], day: DayKey, options: DailyReviewOptions): DailyReview {
  const records = all.filter((record) => record.reportDay === day);

  const carriedOver = all.filter((record) => {
    if (!record.reportDay || record.reportDay >= day) return false;
    if (!record.resolved) return true;
    const resolvedDay = dayKeyOf(record.resolvedAt);
    return resolvedDay !== null && resolvedDay >= day;
  });

  // Overview
  const resolved = records.filter((record) => record.resolved);
  const resolvedSameDay = resolved.filter((record) => inDay(record.resolvedAt, day)).length;
  const resolvedUnknownTime = resolved.filter((record) => record.resolvedAt === null).length;
  const timeline = all.flatMap((record) => record.timeline.filter((item) => inDay(item.ms, day))).sort(compareItems);

  const interventionKeys = new Set<string>();
  for (const record of all) {
    for (const intervention of record.interventions) {
      if (inDay(intervention.startedAt, day)) interventionKeys.add(`${record.incident.id}:${intervention.teamId}`);
    }
  }

  const overview: DailyOverview = {
    total: records.length,
    resolved: resolved.length,
    resolvedSameDay,
    resolvedLater: resolved.length - resolvedSameDay - resolvedUnknownTime,
    resolvedUnknownTime,
    open: records.length - resolved.length,
    critical: records.filter((record) => record.severity === "critica").length,
    resolution: measure(resolved.map((record) => record.resolutionMs)),
    arrival: measure(records.map((record) => record.arrivalMs)),
    interventions: interventionKeys.size,
  };

  // Categorii
  const categoryMap = new Map<CategoryId | null, CategoryRow>();
  for (const record of records) {
    const row = categoryMap.get(record.category.id) ?? { id: record.category.id, count: 0, severity: emptySeverityCounts() };
    row.count += 1;
    row.severity[record.severity ?? "none"] += 1;
    categoryMap.set(record.category.id, row);
  }
  const categories = sortCounts([...categoryMap.values()]);

  // Departamente
  const departmentMap = new Map<DepartmentId | null, HistoryRecord[]>();
  for (const record of records) departmentMap.set(record.departmentId, [...(departmentMap.get(record.departmentId) ?? []), record]);
  const departments = sortCounts(
    [...departmentMap].map(([id, list]) => ({
      id,
      total: list.length,
      assigned: list.filter((record) => record.incident.teamId !== null).length,
      resolved: list.filter((record) => record.resolved).length,
      open: list.filter((record) => !record.resolved).length,
      response: measure(list.map((record) => record.responseMs)),
      arrival: measure(list.map((record) => record.arrivalMs)),
      resolution: measure(list.map((record) => record.resolutionMs)),
    })),
  );

  // Tendință: doar dacă există date în cel puțin două zile până la ziua aleasă.
  const days = availableDays(all)
    .filter((item) => item <= day)
    .slice(0, options.trendDays ?? 7)
    .reverse();
  let trend: CategoryTrend | null = null;
  if (days.length >= 2) {
    const categoryIds = new Set<CategoryId | null>();
    for (const record of all) if (record.reportDay && days.includes(record.reportDay)) categoryIds.add(record.category.id);
    trend = {
      days,
      rows: [...categoryIds].map((id) => ({
        id,
        counts: days.map((item) => all.filter((record) => record.reportDay === item && record.category.id === id).length),
      })),
    };
  }

  return {
    day,
    records,
    carriedOver,
    overview,
    categories,
    departments,
    trend,
    timeline,
    insights: insightsFor(records, timeline, options),
  };
}
