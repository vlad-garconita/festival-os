import { TEAMS, ZONES } from "@/lib/mock-data";
import type { DepartmentId, Incident } from "@/lib/types";
import type { AlertMode } from "./schema";
import type { StaffCandidate, StaffRole, ZoneStaffing } from "./types";

// StaffMatchingService: eligibilitatea personalului, calculată DETERMINIST din date reale
// (echipe, zone, incidente în lucru, refuzuri). AI-ul alege doar dintre acești candidați,
// iar validatorul respinge orice id care nu e aici.

const ROLE_BY_DEPARTMENT: Record<DepartmentId, StaffRole> = {
  securitate: "security",
  medical: "medical",
  tehnic: "technical",
  logistica: "logistics",
  curatenie: "volunteer",
};

// Zonele care nu au voie să rămână fără personal (porți, acces, punct medical).
const CRITICAL_ZONE_KINDS = new Set(["intrare"]);
const CRITICAL_ZONE_IDS = new Set(["medical", "medical-plaja"]);
const WALKING_SPEED_MPS = 1.2; // viteză de mers prin mulțime, folosită doar pentru o estimare

export interface MatchingConfig {
  metersPerMapUnit: number;
}

export function zoneById(id: string) {
  return ZONES.find((zone) => zone.id === id) ?? null;
}

export function zoneDistanceMeters(fromZoneId: string, toZoneId: string, config: MatchingConfig) {
  if (fromZoneId === toZoneId) return 0;
  const from = zoneById(fromZoneId);
  const to = zoneById(toZoneId);
  if (!from || !to) return Number.POSITIVE_INFINITY;
  return Math.round(Math.hypot(from.x - to.x, from.y - to.y) * config.metersPerMapUnit);
}

export function estimatedArrivalSeconds(distanceMeters: number) {
  return Number.isFinite(distanceMeters) ? Math.round(distanceMeters / WALKING_SPEED_MPS) : null;
}

function alertModeForZone(zoneId: string): AlertMode {
  const zone = zoneById(zoneId);
  if (zone?.kind === "scena") return "HIGH_NOISE_STAGE";
  if (zone && CRITICAL_ZONE_IDS.has(zone.id)) return "DISCREET_VIBE";
  return "NORMAL";
}

export function buildStaff(
  incidentZoneId: string,
  incidentId: string,
  incidents: Incident[],
  declinedIds: string[],
  config: MatchingConfig,
): StaffCandidate[] {
  return TEAMS.map((team) => {
    const busy = incidents.find(
      (other) => other.id !== incidentId && other.teamId === team.id && (other.status === "in_lucru" || other.status === "aprobat"),
    );
    const declined = declinedIds.includes(team.id);
    const zone = zoneById(team.zoneId);
    return {
      id: team.id,
      name: team.name,
      role: ROLE_BY_DEPARTMENT[team.departmentId],
      department_id: team.departmentId,
      current_zone: team.zoneId,
      landmark_nearby: zone?.name ?? team.zoneId,
      status: busy || declined ? "NU POT" : "ACTIV",
      status_reason: declined
        ? "A răspuns NU POT / OCUPAT sau a devenit indisponibilă"
        : busy
          ? `Ocupată cu ${busy.id} (${busy.status === "in_lucru" ? "intervenție în curs" : "sarcină aprobată, neîncepută"})`
          : null,
      distance_meters: zoneDistanceMeters(team.zoneId, incidentZoneId, config),
      battery_percent: null,
      shift_ending_soon: null,
      signal_ok: null,
      preferred_alert_mode: alertModeForZone(team.zoneId),
    } satisfies StaffCandidate;
  }).sort((a, b) => a.distance_meters - b.distance_meters);
}

export function zoneStaffing(staff: StaffCandidate[]): ZoneStaffing[] {
  return ZONES.map((zone) => {
    const critical = CRITICAL_ZONE_KINDS.has(zone.kind) || CRITICAL_ZONE_IDS.has(zone.id);
    return {
      zone: zone.id,
      zone_name: zone.name,
      critical,
      min_required: critical ? 1 : 0,
      active_staff: staff.filter((member) => member.current_zone === zone.id && member.status === "ACTIV").length,
    };
  });
}

// Cine poate fi notificat în valul curent: activ, cu semnal neconfirmat-rău, nerefuzat,
// nenotificat deja și în raza valului. Pe ultimul val, dacă nu mai e nimeni nou,
// se acceptă și personal deja notificat care nu a refuzat (regula de excepție din specificație).
export function eligibleForWave(
  staff: StaffCandidate[],
  radiusMeters: number,
  alreadyPinged: string[],
  declined: string[],
  isFinalWave: boolean,
) {
  const base = staff.filter(
    (member) =>
      member.status === "ACTIV" &&
      member.signal_ok !== false &&
      !declined.includes(member.id) &&
      member.distance_meters <= radiusMeters,
  );
  const fresh = base.filter((member) => !alreadyPinged.includes(member.id));
  if (fresh.length > 0 || !isFinalWave) return fresh;
  return base;
}

// Ar lăsa mutarea acestei echipe o zonă critică sub minimul de personal?
export function leavesCriticalZoneUnderstaffed(member: StaffCandidate, staffing: ZoneStaffing[]) {
  const zone = staffing.find((item) => item.zone === member.current_zone);
  return Boolean(zone?.critical && zone.active_staff - 1 < zone.min_required);
}
