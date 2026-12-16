import { hasArrived, lastAnswer, type OpsEvent } from "@/lib/field/events";
import { dispatchedTeamIds } from "@/lib/dispatch/plan";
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
 * Echipele aflate pe drum: trimise la un incident (principale sau sprijin), care nu au refuzat și nu au ajuns.
 * O echipă nu poate merge în două locuri: contează sarcina cea mai gravă, apoi cea deja începută.
 * `own`: echipa acestui telefon pornește din poziția GPS, dacă o știm, nu de la post.
 */
export function teamMovements(
  incidents: readonly PlacedIncident[],
  teams: readonly PlacedTeam[],
  events: OpsEvent[],
  own: { teamId: string; point: MapPoint } | null = null,
): TeamMovement[] {
  const active = incidents
    .filter(({ incident }) => incident.status === "aprobat" || incident.status === "in_lucru")
    .map((target) => ({
      target,
      teamIds: new Set(
        dispatchedTeamIds(events, target.incident).filter((teamId) => {
          const answer = lastAnswer(events, target.incident.id, teamId);
          return teamId === target.incident.teamId || (answer !== "NU_POT" && answer !== "OCUPAT");
        }),
      ),
    }))
    .sort(
      ({ target: a }, { target: b }) =>
        (a.incident.triage ? RANK[a.incident.triage.severity] : 4) - (b.incident.triage ? RANK[b.incident.triage.severity] : 4) ||
        Number(b.incident.status === "in_lucru") - Number(a.incident.status === "in_lucru") ||
        a.incident.id.localeCompare(b.incident.id),
    );

  return teams.flatMap((placed) => {
    const { team } = placed;
    const task = active.find(({ teamIds }) => teamIds.has(team.id));
    if (!task || hasArrived(events, task.target.incident.id, team.id)) return [];
    const points = routeTo(task.target, placed, own?.teamId === team.id ? own.point : null);
    return [{ team, incidentId: task.target.incident.id, points, meters: routeLength(points) * METERS_PER_UNIT }];
  });
}

/** Unde ajunge echipa. Incidentele cunoscute doar după zonă au același loc, deci și echipele lor sosesc împreună. */
export const endpoint = ({ points }: Pick<TeamMovement, "points">) => points[points.length - 1].join(",");

/** „240 m”, rotunjit la 10 m: postul și locul incidentului nu sunt măsurate mai exact. */
export const formatMeters = (meters: number) => `${Math.max(10, Math.round(meters / 10) * 10)} m`;
