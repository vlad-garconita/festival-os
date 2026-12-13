import { SEVERITY_LABEL, departmentName, teamName, zoneName } from "@/lib/labels";
import { categoryLabel } from "../history-format";
import { hourLabel, hourlySeries, type Avg, type AuditReport } from "./model";

// Faptele unei zile, trimise la AI. Doar cifre calculate din Supabase și etichete; fără nume de persoane
// și fără descrierile incidentelor (text liber de la raportori). Duratele sunt în minute întregi, ca
// verificarea pe server să poată compara exact numerele din răspuns.

export function minutes(value: Avg | number | null): number | null {
  const ms = typeof value === "number" || value === null ? value : value.ms;
  return ms === null ? null : Math.round(ms / 60_000);
}

export function buildFacts(report: AuditReport) {
  const evidence = new Set<string>(["overview"]);
  const hourly = hourlySeries(report.records, "total", {})[0].values;
  const hours = hourly
    .map((count, index) => ({ hour: hourLabel(index), count }))
    .filter((row) => row.count > 0)
    .map((row) => {
      evidence.add(`hour:${row.hour}`);
      return row;
    });

  const zones = report.zones
    .filter((zone) => zone.count > 0)
    .map((zone) => {
      evidence.add(`zone:${zone.zoneId}`);
      return {
        id: `zone:${zone.zoneId}`,
        name: zoneName(zone.zoneId),
        incidents: zone.count,
        critical: zone.severity.critica,
        high: zone.severity.ridicata,
        crowd_related: zone.crowd,
        repeated_categories: zone.repeated.map((id) => categoryLabel(id === "none" ? null : id)),
        response_min: minutes(zone.response),
        response_measured: zone.response.n,
        risk_score: zone.score,
        risk_level: zone.level,
      };
    });

  const teams = report.teams
    .filter((team) => team.pinged + team.handled + team.interventions > 0)
    .map((team) => {
      evidence.add(`team:${team.teamId}`);
      return {
        id: `team:${team.teamId}`,
        name: teamName(team.teamId),
        department: departmentName(team.departmentId),
        notified: team.pinged,
        interventions: team.interventions,
        assigned: team.handled,
        resolved: team.resolved,
        completion_percent: team.completion === null ? null : Math.round(team.completion * 100),
        severe_assigned: team.severe,
        arrival_min: minutes(team.arrival),
        arrival_measured: team.arrival.n,
        resolution_min: minutes(team.resolution),
        reinforcement_requests: team.escalated,
        declined: team.declined,
        unanswered: team.unanswered,
      };
    });

  const departments = report.departmentPerformance
    .filter((row) => row.handled + row.interventions > 0 || row.response.n > 0)
    .map((row) => {
      evidence.add(`department:${row.departmentId}`);
      return {
        id: `department:${row.departmentId}`,
        name: departmentName(row.departmentId),
        interventions: row.interventions,
        assigned: row.handled,
        resolved: row.resolved,
        response_min: minutes(row.response),
        response_measured: row.response.n,
        resolution_min: minutes(row.resolution),
      };
    });

  const categories = report.categories.map((row) => {
    evidence.add(`category:${row.id}`);
    return { id: `category:${row.id}`, name: categoryLabel(row.id === "none" ? null : row.id), incidents: row.count };
  });

  const incidents = report.records.map((record) => {
    evidence.add(`incident:${record.incident.id}`);
    return {
      id: `incident:${record.incident.id}`,
      type: record.incident.triage?.type ?? null,
      severity: record.severity ? SEVERITY_LABEL[record.severity] : null,
      zone: zoneName(record.incident.zoneId),
      status: record.incident.status,
      response_min: minutes(record.responseMs),
      resolution_min: minutes(record.resolutionMs),
    };
  });

  const o = report.overview;
  return {
    festival: report.festival.name,
    operational_day: report.day,
    day_starts_at: hourLabel(0),
    day_complete: report.final,
    filters: report.filters,
    overview: {
      total: o.total,
      critical: o.critical,
      high: o.high,
      resolved: o.resolved,
      open: o.open,
      interventions: o.interventions,
      response_min: minutes(o.response),
      response_measured: o.response.n,
      resolution_min: minutes(o.resolution),
      resolution_measured: o.resolution.n,
    },
    previous_day: report.previous
      ? {
          total: report.previous.total,
          critical: report.previous.critical,
          response_min: minutes(report.previous.response),
          response_measured: report.previous.response.n,
        }
      : null,
    severity: { critical: report.severity.critica, high: report.severity.ridicata, medium: report.severity.medie, low: report.severity.scazuta, not_analysed: report.severity.none },
    incidents_by_hour: hours,
    categories,
    zones,
    teams,
    departments,
    incidents,
    incidents_with_unknown_zone: report.unknownZone.length,
    evidence_ids: [...evidence],
  };
}

export type AuditFacts = ReturnType<typeof buildFacts>;
