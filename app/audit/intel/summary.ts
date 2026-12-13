import { departmentName, teamName, zoneName } from "@/lib/labels";
import { formatDayLong } from "../history-format";
import { RISK_LABEL } from "./export";
import type { AuditReport } from "./model";
import { duration } from "./ui";

/** Rezumatul factual al zilei: propoziții construite direct din cifre (nu de AI). */
export function factualSummary(report: AuditReport): string[] {
  const o = report.overview;
  if (o.total === 0) return [`${formatDayLong(report.day)}: niciun incident înregistrat în selecție.`];
  const lines = [
    `${formatDayLong(report.day)}: ${o.total} ${o.total === 1 ? "incident" : "incidente"} (${o.critical} critice, ${o.high} cu gravitate ridicată), ${o.resolved} rezolvate, ${o.open} încă deschise.`,
  ];
  if (o.response.n) lines.push(`Timp mediu de răspuns: ${duration(o.response)} (măsurat la ${o.response.n}); rezolvare: ${duration(o.resolution)} (la ${o.resolution.n}).`);
  else lines.push("Nicio intervenție începută: timpul de răspuns nu se poate măsura.");
  const risky = report.zones.filter((zone) => zone.level === "high" || zone.level === "critical");
  if (risky.length) lines.push(`Zone cu risc ridicat: ${risky.map((zone) => `${zoneName(zone.zoneId)} (${RISK_LABEL[zone.level].toLowerCase()}, ${zone.count} incidente)`).join(", ")}.`);
  const busiest = [...report.teams].sort((a, b) => b.interventions - a.interventions)[0];
  if (busiest && busiest.interventions > 0) lines.push(`Cea mai activă echipă: ${teamName(busiest.teamId)} (${departmentName(busiest.departmentId)}), ${busiest.interventions} intervenții.`);
  if (!report.final) lines.push("Ziua operațională nu s-a încheiat: raportul este provizoriu și se actualizează cu datele noi.");
  return lines;
}
