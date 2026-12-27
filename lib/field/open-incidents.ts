import type { Incident, Severity } from "@/lib/types";

const RANK: Record<Severity, number> = { critica: 0, ridicata: 1, medie: 2, scazuta: 3 };
const rank = (incident: Incident) => (incident.triage ? RANK[incident.triage.severity] : 4);
const reportedAt = (incident: Incident) => incident.history[0]?.at ?? "";

/** Incidentele nerezolvate: întâi cele mai grave, apoi cele mai noi. Numerele de pe Acasă și lista vin din același loc. */
export function openIncidents(incidents: Incident[], onlyCritical = false) {
  return incidents
    .filter((incident) => incident.status !== "rezolvat" && (!onlyCritical || incident.triage?.severity === "critica"))
    .sort((a, b) => rank(a) - rank(b) || reportedAt(b).localeCompare(reportedAt(a)));
}
