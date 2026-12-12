import { FESTIVAL, ZONES } from "@/lib/mock-data";
import type { Incident } from "@/lib/types";
import { readAnalysis } from "./triage";
import { buildStaff, eligibleForWave, zoneById, zoneStaffing, type MatchingConfig } from "./staff-matching";
import type { AIRequestBody, IncidentAIInput } from "./types";

// Construiește intrarea pentru AI DOAR din date reale: incidentele din baza de date,
// echipele și zonele festivalului. Ce lipsește e listat explicit în data_gaps.

export interface ContextConfig extends MatchingConfig {
  waveRadiiMeters: number[];
  festivalContext: unknown;
}

const CLUSTER_WINDOW_MIN = 15;
const REPORT_WINDOW_MIN = 10;

function reportedAt(incident: Incident) {
  return Date.parse(incident.history[0]?.at ?? "");
}

export function defaultFestivalContext() {
  return {
    name: FESTIVAL.name,
    day: FESTIVAL.day,
    capacity: FESTIVAL.capacity,
    simulation: true,
    zones: ZONES.map((zone) => ({ id: zone.id, name: zone.name, kind: zone.kind })),
  };
}

export function buildAIInput(body: AIRequestBody, incident: Incident, incidents: Incident[], config: ContextConfig): IncidentAIInput {
  const radii = config.waveRadiiMeters;
  const wave = Math.min(Math.max(1, Math.round(body.ping_wave ?? 1)), radii.length);
  const radius = radii[wave - 1];
  const declined = body.declined_or_unavailable_ids ?? [];
  const alreadyPinged = body.already_pinged_ids ?? [];

  const at = reportedAt(incident);
  const minutesBefore = (other: Incident) => Math.round((at - reportedAt(other)) / 60000);
  const sameZoneRecent = incidents.filter(
    (other) => other.zoneId === incident.zoneId && Math.abs(minutesBefore(other)) <= CLUSTER_WINDOW_MIN,
  );
  const reportsLast10 = incidents.filter(
    (other) => other.zoneId === incident.zoneId && minutesBefore(other) >= 0 && minutesBefore(other) <= REPORT_WINDOW_MIN,
  ).length;

  const recent = incidents
    .filter((other) => other.id !== incident.id && Math.abs(minutesBefore(other)) <= CLUSTER_WINDOW_MIN)
    .slice(0, 20)
    .map((other) => ({
      id: other.id,
      zone: other.zoneId,
      status: other.status,
      type: other.triage?.type ?? null,
      description: other.description,
      minutes_before: minutesBefore(other),
    }));

  const staff = buildStaff(incident.zoneId, incident.id, incidents, declined, config);
  const eligible = eligibleForWave(staff, radius, alreadyPinged, declined, wave === radii.length);
  const previous = readAnalysis(incident.triage);

  return {
    festival_context: config.festivalContext,
    mode: body.mode,
    ping_wave: wave,
    max_radius_meters: radius,
    wave_radii_meters: radii,
    already_pinged_ids: alreadyPinged,
    declined_or_unavailable_ids: declined,
    reinforcements_requested: Boolean(body.reinforcements_requested),
    field_update_context: body.field_update_context ?? undefined,
    incident: {
      id: incident.id,
      zone: incident.zoneId,
      landmark: zoneById(incident.zoneId)?.name ?? incident.zoneId,
      type: incident.triage?.type ?? "nedeterminat (raport brut din teren)",
      description: incident.description,
      timestamp: incident.history[0]?.at ?? "",
      reports_count_last_10m: reportsLast10,
    },
    recent_incidents: recent,
    computed_cluster: { count: sameZoneRecent.length, incident_ids: sameZoneRecent.map((item) => item.id) },
    zone_staffing_counts: zoneStaffing(staff),
    nearby_staff: staff,
    eligible_staff_ids: eligible.map((member) => member.id),
    previous_analysis: previous
      ? { severity: previous.severity, solution_summary: previous.solution_summary, ping_staff_ids: previous.ping_staff_ids }
      : null,
    manager_custom_solution: body.manager_custom_solution?.trim() || null,
    data_gaps: [
      "Unitatea de personal este echipa, nu angajatul individual.",
      "Nivelul bateriei, calitatea semnalului și sfârșitul turei nu sunt raportate încă: valorile sunt null.",
      "Distanțele sunt calculate între centrele zonelor pe harta de simulare, nu din GPS.",
    ],
  };
}
