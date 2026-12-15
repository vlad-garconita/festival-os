import type { StatusTone } from "@/components/ui/status-dot";
import { SEVERITY_FROM_AI } from "@/lib/ai/triage";
import { MANAGER_DEADLINE_MS } from "@/lib/hierarchy";
import { DEPARTMENTS } from "@/lib/mock-data";
import { HISTORY_LABEL, SEVERITY_LABEL, departmentName, teamName, zoneName } from "@/lib/labels";
import type { AISeverity } from "@/lib/ai/schema";
import type { DepartmentId } from "@/lib/types";
import { CATEGORIES, FESTIVAL_TIME_ZONE, type CategoryId, type DayKey, type Insight, type TimelineItem, type TimelineKind } from "./history-model";

// Afișarea Istoricului: etichete și formatări. Calculele sunt în `history-model.ts`.

export const UNAVAILABLE = "Indisponibil";

const DAY_LONG = new Intl.DateTimeFormat("ro-RO", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const DAY_SHORT = new Intl.DateTimeFormat("ro-RO", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const DATE_TIME = new Intl.DateTimeFormat("ro-RO", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: FESTIVAL_TIME_ZONE,
});
const CLOCK = new Intl.DateTimeFormat("ro-RO", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: FESTIVAL_TIME_ZONE });
const CLOCK_SHORT = new Intl.DateTimeFormat("ro-RO", { hour: "2-digit", minute: "2-digit", timeZone: FESTIVAL_TIME_ZONE });

/** Ziua „AAAA-LL-ZZ” e deja în fusul festivalului; o afișăm ca dată calendaristică, fără conversie. */
function dayDate(day: DayKey) {
  return new Date(`${day}T12:00:00Z`);
}

export function formatDayLong(day: DayKey) {
  const text = DAY_LONG.format(dayDate(day));
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatDayShort(day: DayKey) {
  return DAY_SHORT.format(dayDate(day));
}

export function formatDateTime(ms: number | null) {
  return ms === null ? UNAVAILABLE : DATE_TIME.format(ms);
}

export function formatClock(ms: number | null, withSeconds = true) {
  if (ms === null) return "--:--";
  return (withSeconds ? CLOCK : CLOCK_SHORT).format(ms);
}

export function shortId(id: string) {
  return id.length > 12 ? `${id.slice(0, 8)}…` : id;
}

export const CATEGORY_LABEL = Object.fromEntries(CATEGORIES.map((category) => [category.id, category.label])) as Record<CategoryId, string>;

export function categoryLabel(id: CategoryId | null) {
  return id ? CATEGORY_LABEL[id] : "Neclasificat";
}

export function departmentLabel(id: DepartmentId | null) {
  return id ? departmentName(id) : "Fără departament";
}

export const DEPARTMENT_OPTIONS = DEPARTMENTS;

const KIND_LABEL: Record<TimelineKind, string> = {
  report: "Raport din teren",
  status: "Schimbare de status",
  resolution: "Rezolvat",
  ai_analysis: "Analiză AI",
  ai_failure: "Analiza AI a eșuat",
  decision: "Decizie",
  ping: "Notificare trimisă",
  ack: "Notificare confirmată",
  response: "Răspuns echipă",
  arrival: "Echipa a ajuns",
  claim: "Întărire preluată",
  message: "Mesaj",
  other: "Eveniment din jurnal",
};

export const KIND_TONE: Record<TimelineKind, StatusTone> = {
  report: "low",
  status: "secondary",
  resolution: "done",
  ai_analysis: "ai",
  ai_failure: "high",
  decision: "accent",
  ping: "secondary",
  ack: "done",
  response: "medium",
  arrival: "accent",
  claim: "accent",
  message: "secondary",
  other: "low",
};

/** Grupurile de filtrare din cronologia zilei. */
export const TIMELINE_GROUPS: { id: string; label: string; kinds: TimelineKind[] }[] = [
  { id: "reports", label: "Rapoarte", kinds: ["report"] },
  { id: "status", label: "Statusuri", kinds: ["status"] },
  { id: "ai", label: "Analize AI", kinds: ["ai_analysis", "ai_failure"] },
  { id: "pings", label: "Notificări", kinds: ["ping"] },
  { id: "responses", label: "Răspunsuri", kinds: ["response", "claim"] },
  { id: "arrivals", label: "Sosiri", kinds: ["arrival"] },
  { id: "decisions", label: "Decizii", kinds: ["decision"] },
  { id: "acks", label: "Confirmări", kinds: ["ack"] },
  { id: "resolutions", label: "Rezolvări", kinds: ["resolution"] },
  { id: "other", label: "Altele", kinds: ["message", "other"] },
];

const DECISION_LABEL: Record<string, string> = {
  APPROVE: "Aprobat, echipă trimisă",
  AUTO_DISPATCH: "Dispecerat automat",
  MANUAL_TRIAGE: "Analiză manuală",
  MODIFY: "Soluția AI modificată",
  DIRECTOR_EDIT: "Modificat de director",
  RECALL: "Echipă retrasă de director",
  REJECT: "Propunerea AI respinsă",
  CALL_ROOM_CREATED: "Cameră de apel creată",
};

const ANSWER_LABEL: Record<string, string> = {
  POT: "Pot",
  NU_POT: "Nu pot",
  OCUPAT: "Ocupat",
  INTARIRI: "Cere întăriri",
  SOSIT: "Am ajuns",
};

const AI_MODE_LABEL: Record<string, string> = {
  INITIAL_TRIAGE: "analiză inițială",
  MANAGER_OVERRIDE: "după decizia managerului",
  WAVE_ESCALATION_OR_REROUTE: "val nou de notificări",
};

export function decisionLabel(decision: string | null) {
  return decision ? (DECISION_LABEL[decision] ?? decision) : "Decizie";
}

export function answerLabel(answer: string | null) {
  return answer ? (ANSWER_LABEL[answer] ?? answer) : "Răspuns";
}

export function aiSeverityLabel(value: string | null) {
  const severity = value ? SEVERITY_FROM_AI[value as AISeverity] : undefined;
  return severity ? SEVERITY_LABEL[severity].toLowerCase() : null;
}

/** Titlul unui pas din cronologie. */
export function itemTitle(item: TimelineItem) {
  switch (item.kind) {
    case "report":
    case "status":
    case "resolution":
      return item.status ? HISTORY_LABEL[item.status] : KIND_LABEL[item.kind];
    case "decision":
      return decisionLabel(item.decision);
    case "response":
      return `Răspuns: ${answerLabel(item.answer)}`;
    case "ai_analysis":
      return `Analiză AI${item.aiMode ? `, ${AI_MODE_LABEL[item.aiMode] ?? item.aiMode}` : ""}`;
    default:
      return KIND_LABEL[item.kind];
  }
}

/** Detaliile unui pas, doar din câmpurile prezente. */
export function itemDetails(item: TimelineItem): string[] {
  const details: string[] = [];
  if (item.decision && (item.kind === "status" || item.kind === "report")) details.push(decisionLabel(item.decision));
  const severity = aiSeverityLabel(item.aiSeverity);
  if (severity) details.push(`severitate recomandată: ${severity}`);
  if (item.teamId && item.kind !== "report") details.push(`echipa: ${teamName(item.teamId)}`);
  if (item.wave !== null) details.push(`val ${item.wave}`);
  if (item.role === "reinforcement") details.push("întărire");
  if (item.automatic) details.push("automat");
  return details;
}

export function sourceLabel(item: TimelineItem) {
  if (item.sources.length > 1) return "istoric + jurnal";
  return item.sources[0] === "incidents.history" ? "istoric" : "jurnal";
}

/** Textul unei observații din Daily Review; fiecare are lista incidentelor care o susțin. */
function plural(count: number, one: string, many: string) {
  return count === 1 ? `1 ${one}` : `${count} ${many}`;
}

export function insightText(insight: Insight): { title: string; detail: string } {
  const count = insight.incidentIds.length;
  const one = count === 1;
  const incidents = plural(count, "incident", "incidente");
  const times = insight.value ?? 0;
  switch (insight.kind) {
    case "recurring_type":
      return { title: `Tip recurent: ${insight.subject}`, detail: `${incidents} cu aceeași etichetă de analiză.` };
    case "problem_zone":
      return {
        title: `Zonă cu probleme: ${zoneName(insight.subject ?? "")}`,
        detail: `${incidents} ${one ? "raportat" : "raportate"}${times ? `, ${one ? "critic" : `din care ${times} ${times === 1 ? "critic" : "critice"}`}` : ""}.`,
      };
    case "unresolved":
      return { title: "Incidente nerezolvate", detail: `${incidents} fără statusul „rezolvat” până acum.` };
    case "awaiting_decision":
      return { title: "Așteaptă decizia managerului", detail: `${incidents} ${one ? "analizat" : "analizate"}, fără echipă aprobată.` };
    case "not_analyzed":
      return { title: "Rapoarte neanalizate", detail: `${incidents} ${one ? "a rămas" : "au rămas"} la „raportat”.` };
    case "slow_decision":
      return {
        title: `Decizii peste termenul de ${formatLongDuration(MANAGER_DEADLINE_MS)}`,
        detail: `${incidents}; cea mai lungă așteptare între analiză și aprobare: ${formatLongDuration(insight.value)}.`,
      };
    case "ai_failure":
      return { title: "Analize AI eșuate", detail: `${plural(times, "rulare eșuată", "rulări eșuate")}, la ${incidents}.` };
    case "declined":
      return { title: "Echipe care au refuzat", detail: `${plural(times, "răspuns", "răspunsuri")} „Nu pot” sau „Ocupat”, la ${incidents}.` };
    case "reinforcements":
      return { title: "Cereri de întăriri", detail: `${plural(times, "cerere", "cereri")}, la ${incidents}.` };
  }
}

/** Ca `formatDuration` din Command Center, dar și peste 24 h (istoricul poate acoperi zile). */
export function formatLongDuration(ms: number | null) {
  if (ms === null || !Number.isFinite(ms) || ms < 0) return "nemăsurabil";
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return `${Math.max(1, Math.round(ms / 1000))} s`;
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} h ${String(minutes % 60).padStart(2, "0")} min`;
  return `${Math.floor(hours / 24)} zile ${hours % 24} h`;
}
