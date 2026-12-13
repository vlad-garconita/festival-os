import { HISTORY_LABEL, SEVERITY_LABEL, departmentName, teamName, zoneName } from "@/lib/labels";
import { categoryLabel, formatDayLong, itemDetails, itemTitle } from "../history-format";
import type { AuditInsightsResult } from "./insights-store";
import { minutes } from "./facts";
import { hourLabel, type AuditReport, type RiskLevel } from "./model";
import { buildXlsx, type Cell, type Sheet } from "./xlsx";

export const RISK_LABEL: Record<RiskLevel, string> = {
  none: "Fără incidente",
  low: "Risc redus",
  moderate: "Risc moderat",
  high: "Risc ridicat",
  critical: "Risc critic",
};

const STAMP = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Bucharest",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** „AAAA-LL-ZZ HH:MM:SS” în ora festivalului: se sortează corect ca text. */
export function stamp(ms: number | null): Cell {
  return ms === null ? null : STAMP.format(ms);
}

function percent(value: number | null): Cell {
  return value === null ? null : Math.round(value * 100);
}

export function auditSheets(report: AuditReport, insights: AuditInsightsResult | null): Sheet[] {
  const o = report.overview;
  const overview: Sheet = {
    name: "Overview",
    widths: [38, 22, 22],
    rows: [
      ["Indicator", "Valoare", "Ziua precedentă"],
      ["Festival", report.festival.name, null],
      ["Ziua operațională", report.day, null],
      ["Interval", `${stamp(report.window.start)} → ${stamp(report.window.end)}`, null],
      ["Raport", report.final ? "final (ziua s-a încheiat)" : "provizoriu (ziua e în curs)", null],
      ["Generat la", stamp(report.generatedAt), null],
      ["Total incidente", o.total, report.comparison.total.previous],
      ["Incidente critice", o.critical, report.comparison.critical.previous],
      ["Incidente cu gravitate ridicată", o.high, report.comparison.high.previous],
      ["Rezolvate", o.resolved, report.comparison.resolved.previous],
      ["Încă deschise", o.open, report.comparison.open.previous],
      ["Timp mediu de răspuns (min)", minutes(o.response), minutes(report.comparison.response.previous)],
      ["Măsurători răspuns", o.response.n, null],
      ["Timp mediu de rezolvare (min)", minutes(o.resolution), minutes(report.comparison.resolution.previous)],
      ["Măsurători rezolvare", o.resolution.n, null],
      ["Intervenții ale echipelor", o.interventions, report.comparison.interventions.previous],
    ],
  };

  const incidents: Sheet = {
    name: "Incidents",
    widths: [14, 20, 22, 20, 12, 22, 22, 20, 20, 20, 20, 14, 12, 12],
    rows: [
      ["ID", "Raportat", "Tip", "Categorie", "Gravitate", "Departament", "Zonă", "Echipa", "Prima intervenție", "Sosire echipă", "Rezolvat", "Status", "Răspuns (min)", "Rezolvare (min)"],
      ...report.records.map((record): Cell[] => [
        record.incident.id,
        stamp(record.reportedAt),
        record.incident.triage?.type ?? null,
        categoryLabel(record.category.id),
        record.severity ? SEVERITY_LABEL[record.severity] : "Neanalizat",
        record.departmentId ? departmentName(record.departmentId) : null,
        zoneName(record.incident.zoneId),
        record.incident.teamId ? teamName(record.incident.teamId) : null,
        stamp(record.startedAt),
        stamp(record.arrivedAt),
        stamp(record.resolvedAt),
        HISTORY_LABEL[record.incident.status] ?? record.incident.status,
        minutes(record.responseMs),
        minutes(record.resolutionMs),
      ]),
    ],
  };

  const teams: Sheet = {
    name: "Teams Performance",
    widths: [28, 16, 12, 14, 12, 12, 14, 18, 18, 18, 14, 12, 14],
    rows: [
      ["Echipa", "Departament", "Notificată", "Intervenții", "Alocate", "Rezolvate", "Finalizare %", "Critice/ridicate", "Sosire medie (min)", "Rezolvare medie (min)", "Întăriri cerute", "Refuzuri", "Fără răspuns"],
      ...report.teams.map((team): Cell[] => [
        teamName(team.teamId),
        departmentName(team.departmentId),
        team.pinged,
        team.interventions,
        team.handled,
        team.resolved,
        percent(team.completion),
        team.severe,
        minutes(team.arrival),
        minutes(team.resolution),
        team.escalated,
        team.declined,
        team.unanswered,
      ]),
    ],
  };

  const zones: Sheet = {
    name: "Zones & Risk",
    widths: [24, 12, 10, 10, 10, 10, 12, 12, 16, 30, 10, 16],
    rows: [
      ["Zonă", "Incidente", "Critice", "Ridicate", "Medii", "Scăzute", "Mulțime", "Răspuns (min)", "Categorii repetate", "Tipuri", "Scor", "Nivel"],
      ...report.zones.map((zone): Cell[] => [
        zoneName(zone.zoneId),
        zone.count,
        zone.severity.critica,
        zone.severity.ridicata,
        zone.severity.medie,
        zone.severity.scazuta,
        zone.crowd,
        minutes(zone.response),
        zone.repeated.map((id) => categoryLabel(id === "none" ? null : id)).join(", ") || null,
        zone.categories.map((row) => `${categoryLabel(row.id === "none" ? null : row.id)} (${row.count})`).join(", ") || null,
        zone.score,
        RISK_LABEL[zone.level],
      ]),
    ],
  };

  const timeline: Sheet = {
    name: "Timeline",
    widths: [20, 14, 30, 20, 22, 26, 40],
    rows: [
      ["Ora", "Incident", "Eveniment", "Gravitate", "Departament", "Responsabil", "Detalii"],
      ...report.timeline.map(({ item, record }): Cell[] => [
        stamp(item.ms),
        record.incident.id,
        itemTitle(item),
        record.severity ? SEVERITY_LABEL[record.severity] : null,
        record.departmentId ? departmentName(record.departmentId) : null,
        item.teamId ? teamName(item.teamId) : item.actor,
        [...itemDetails(item), item.text].filter(Boolean).join(" · ") || null,
      ]),
    ],
  };

  const ai: Sheet = {
    name: "AI Insights",
    widths: [22, 16, 50, 70, 40],
    rows: [["Secțiune", "Tip", "Titlu / acțiune", "Detaliu / motiv", "Dovezi"]],
  };
  if (!insights) {
    ai.rows.push(["—", null, "Analiza AI nu a fost generată pentru această selecție.", null, null]);
  } else {
    ai.rows.push(["Concluzia zilei", "rezumat", insights.insights.summary.text || "—", null, insights.insights.summary.evidence.join(", ")]);
    for (const item of insights.insights.problems) ai.rows.push(["Probleme", item.basis === "fact" ? "fapt" : "interpretare", item.title, item.detail, item.evidence.join(", ")]);
    for (const item of insights.insights.team_performance) ai.rows.push(["Echipe", item.basis === "fact" ? "fapt" : "interpretare", item.title, item.detail, item.evidence.join(", ")]);
    for (const item of insights.insights.recommendations) ai.rows.push(["Recomandări", "recomandare", item.action, item.reason, item.evidence.join(", ")]);
    for (const gap of insights.insights.data_gaps) ai.rows.push(["Date lipsă", null, gap, null, null]);
    ai.rows.push(["Generat", null, `${insights.provider} · ${insights.model}`, insights.generatedAt, null]);
  }

  return [overview, incidents, teams, zones, timeline, ai];
}

export function downloadXlsx(report: AuditReport, insights: AuditInsightsResult | null) {
  const bytes = buildXlsx(auditSheets(report, insights));
  const blob = new Blob([bytes.slice().buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `festival-os-audit-${report.day}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function reportTitle(report: AuditReport) {
  return `${report.festival.name} · ${formatDayLong(report.day)} · ziua operațională de la ${hourLabel(0)}`;
}
