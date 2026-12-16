import { crewsOf, eventsByIncident, isActive } from "@/lib/dispatch/crews";
import type { OpsEvent } from "@/lib/field/events";
import { METERS_PER_UNIT } from "@/lib/geo";
import type { Severity, Team } from "@/lib/types";
import { routeBetweenZones, routeFromPoint, routeLength, zoneContains, type MapPoint, type PlacedIncident, type PlacedTeam } from "./layout";

// Ce echipă merge unde. Derivat din incidente și din jurnalul operațional, fără stare proprie.

export interface TeamMovement {
  team: Team;
  incidentId: string;
  /** de la echipă, pe alei, până la incident */
  points: MapPoint[];
  meters: number;
  /** spre un incident critic: singurul traseu roșu */
  critical: boolean;
  /** a acceptat sau a pornit; altfel știm doar că a fost trimisă */
  confirmed: boolean;
  /** de când a fost trimisă */
  since: string | null;
}

/** O echipă care a confirmat că a ajuns. */
export interface TeamOnSite {
  team: Team;
  incidentId: string;
  point: MapPoint;
}

const RANK: Record<Severity, number> = { critica: 0, ridicata: 1, medie: 2, scazuta: 3 };

function routeTo({ zone, point }: PlacedIncident, team: PlacedTeam, phone: MapPoint | null): MapPoint[] {
  if (phone) {
    if (zoneContains(zone, phone[0], phone[1], 1)) return [phone, point];
    return [...(routeFromPoint(phone, zone.id) ?? [phone]), point];
  }
  return [...(routeBetweenZones(team.zone.id, zone.id) ?? [team.point]), point];
}

/**
 * Unde e trimisă fiecare echipă (principală sau sprijin), dacă nu a refuzat.
 * O echipă nu poate fi în două locuri: contează sarcina cea mai gravă, apoi cea deja începută.
 */
function teamTasks(incidents: readonly PlacedIncident[], teams: readonly PlacedTeam[], events: readonly OpsEvent[]) {
  const log = eventsByIncident(events);
  const active = incidents
    .filter(({ incident }) => isActive(incident))
    .map((target) => ({ target, crews: crewsOf(target.incident, log.get(target.incident.id)) }))
    .sort(
      ({ target: a }, { target: b }) =>
        (a.incident.triage ? RANK[a.incident.triage.severity] : 4) - (b.incident.triage ? RANK[b.incident.triage.severity] : 4) ||
        Number(b.incident.status === "in_lucru") - Number(a.incident.status === "in_lucru") ||
        a.incident.id.localeCompare(b.incident.id),
    );

  return teams.flatMap((placed) => {
    for (const { target, crews } of active) {
      const crew = crews.find((item) => item.teamId === placed.team.id);
      if (crew) return [{ placed, target, crew }];
    }
    return [];
  });
}

/**
 * Echipele trimise, care nu au ajuns încă.
 * `own`: echipa acestui telefon pornește din poziția GPS, dacă o știm, nu de la post.
 */
export function teamMovements(
  incidents: readonly PlacedIncident[],
  teams: readonly PlacedTeam[],
  events: OpsEvent[],
  own: { teamId: string; point: MapPoint } | null = null,
): TeamMovement[] {
  return teamTasks(incidents, teams, events)
    .filter(({ crew }) => crew.state !== "ajunsa")
    .map(({ placed, target, crew }) => {
      const points = routeTo(target, placed, own?.teamId === placed.team.id ? own.point : null);
      return {
        team: placed.team,
        incidentId: target.incident.id,
        points,
        meters: routeLength(points) * METERS_PER_UNIT,
        critical: target.incident.triage?.severity === "critica",
        confirmed: crew.state === "confirmata",
        since: crew.since,
      };
    });
}

/** Echipele care lucrează la fața locului. Vine din confirmarea lor, nu din GPS. */
export function teamsOnSite(incidents: readonly PlacedIncident[], teams: readonly PlacedTeam[], events: OpsEvent[]): TeamOnSite[] {
  return teamTasks(incidents, teams, events)
    .filter(({ crew }) => crew.state === "ajunsa")
    .map(({ placed, target }) => ({ team: placed.team, incidentId: target.incident.id, point: target.point }));
}

/** Unde ajunge echipa. Incidentele cunoscute doar după zonă au același loc, deci și echipele lor sosesc împreună. */
export const endpoint = ({ points }: Pick<TeamMovement, "points">) => points[points.length - 1].join(",");

/** „240 m”, rotunjit la 10 m: postul și locul incidentului nu sunt măsurate mai exact. */
export const formatMeters = (meters: number) => `${Math.max(10, Math.round(meters / 10) * 10)} m`;
