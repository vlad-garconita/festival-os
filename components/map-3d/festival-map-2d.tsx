"use client";

import { MAP_SIZE, ZONES } from "@/lib/mock-data";
import { groupPlace, incidentCount, type IncidentGroup } from "./groups";
import { BubbleArt, bubbleSize } from "./incident-bubble";
import { PATH_EDGES, PATH_NODES, ROAD_WIDTH, type MapPoint, type PlacedTeam } from "./layout";
import type { TeamMovement, TeamOnSite } from "./movements";
import type { Team } from "@/lib/types";
import { TeamBadge, TeamPin, type VisitState } from "./team-icons";

/**
 * Plan 2D (SVG) folosit când browserul nu are WebGL sau scena 3D nu pornește.
 * Aceleași zone, alei, echipe, trasee și incidente ca harta 3D, aceleași interacțiuni de bază.
 */
export function FestivalMap2D({
  groups,
  teams,
  busyTeamIds,
  movements,
  onSite,
  highlightedTeamIds,
  selectedId,
  focusZoneId,
  onSelectGroup,
  onSelectZone,
  onSelectTeam,
}: {
  groups: IncidentGroup[];
  teams: PlacedTeam[];
  busyTeamIds: ReadonlySet<string>;
  movements: TeamMovement[];
  onSite: TeamOnSite[];
  highlightedTeamIds: ReadonlySet<string>;
  selectedId: string | null;
  focusZoneId: string | null;
  onSelectGroup: (group: IncidentGroup) => void;
  onSelectZone: (id: string) => void;
  onSelectTeam: (id: string) => void;
}) {
  const visits: { team: Team; incidentId: string; at: MapPoint; state: VisitState }[] = [
    ...movements.map(({ team, incidentId, points, confirmed }) => ({ team, incidentId, at: points[points.length - 1], state: confirmed ? ("confirmata" as const) : ("trimisa" as const) })),
    ...onSite.map(({ team, incidentId, point }) => ({ team, incidentId, at: point, state: "ajunsa" as const })),
  ];
  const sent = new Set(visits.map((item) => item.team.id));
  return (
    <svg viewBox={`0 0 ${MAP_SIZE.width} ${MAP_SIZE.depth}`} role="group" aria-label="Planul festivalului (2D)" className="h-full w-full">
      <rect x="0" y="0" width={MAP_SIZE.width} height="1.5" fill="var(--color-surface)" />
      {PATH_EDGES.map(({ from, to, kind }) => (
        <line
          key={`${from}-${to}`}
          x1={PATH_NODES[from][0]}
          y1={PATH_NODES[from][1]}
          x2={PATH_NODES[to][0]}
          y2={PATH_NODES[to][1]}
          stroke="var(--color-surface)"
          strokeWidth={ROAD_WIDTH[kind]}
          strokeLinecap="round"
        />
      ))}
      {ZONES.map((zone) => (
        <g key={zone.id} onClick={() => onSelectZone(zone.id)} className="cursor-pointer">
          <rect
            x={zone.x - zone.width / 2}
            y={zone.y - zone.depth / 2}
            width={zone.width}
            height={zone.depth}
            rx={zone.kind === "intrare" ? 2.5 : 0.8}
            fill={zone.kind === "scena" ? "var(--color-raised)" : "var(--color-surface)"}
            stroke={zone.id === focusZoneId ? "var(--color-accent)" : "var(--color-line)"}
            strokeWidth={zone.id === focusZoneId ? 0.6 : 0.3}
          />
        </g>
      ))}
      {movements.map(({ team, points, critical }) => {
        const [x, y] = points[points.length - 1];
        return (
          <g key={team.id} opacity={highlightedTeamIds.size > 0 && !highlightedTeamIds.has(team.id) ? 0.35 : 1} stroke={critical ? "var(--color-critical)" : "var(--color-muted)"} fill="none">
            <polyline points={points.map((point) => point.join(",")).join(" ")} strokeWidth="0.9" strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={x} cy={y} r="2.6" strokeWidth="0.7" />
          </g>
        );
      })}
      {teams.filter(({ team }) => !sent.has(team.id)).map(({ team, point, slot }) => (
        <g
          key={team.id}
          role="button"
          tabIndex={0}
          aria-label={`${team.name}, echipă ${busyTeamIds.has(team.id) ? "ocupată" : "liberă"}`}
          className="cursor-pointer"
          onClick={() => onSelectTeam(team.id)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onSelectTeam(team.id);
            }
          }}
        >
          <TeamBadge departmentId={team.departmentId} className={busyTeamIds.has(team.id) ? "opacity-40 grayscale" : ""} x={point[0] - 2 + slot * 4.2} y={point[1] - 4} width={4} height={4} />
        </g>
      ))}
      {groups.map((group) => {
        const { key, items, point } = group;
        const single = items.length === 1 ? items[0].incident : null;
        const selected = items.some((item) => item.incident.id === selectedId);
        const size = bubbleSize(group) / 8;
        return (
          <g
            key={key}
            role="button"
            tabIndex={0}
            aria-label={single ? `${single.triage?.type ?? "Incident neanalizat"}, ${groupPlace(items)}` : `${groupPlace(items)}: ${incidentCount(items.length)}`}
            aria-pressed={selected}
            className="cursor-pointer"
            onClick={() => onSelectGroup(group)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelectGroup(group);
              }
            }}
          >
            <circle cx={point[0]} cy={point[1]} r="3" fill="transparent" />
            <svg x={point[0] - size / 2} y={point[1] - size / 2} width={size} height={size} viewBox="0 0 44 44" className="overflow-visible">
              <BubbleArt group={group} selected={selected} />
            </svg>
          </g>
        );
      })}
      {visits.map(({ team, incidentId, at, state }, index) => {
        const before = visits.slice(0, index).filter((item) => item.incidentId === incidentId).length;
        return (
          <g
            key={team.id}
            role="button"
            tabIndex={0}
            aria-label={`${team.name}, ${state === "ajunsa" ? "a ajuns" : state === "confirmata" ? "vine" : "fără răspuns"}`}
            className="cursor-pointer"
            onClick={() => onSelectTeam(team.id)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelectTeam(team.id);
              }
            }}
          >
            <TeamPin departmentId={team.departmentId} state={state} className="" x={at[0] - 1.5 + before * 3} y={at[1] - 6.2} width={3} height={3} />
          </g>
        );
      })}
      {/* numele stau deasupra, cu contur, ca să se citească și printre bule */}
      <g pointerEvents="none" textAnchor="middle" fill="var(--color-ink)" stroke="var(--color-night)" strokeWidth="0.7" paintOrder="stroke" strokeLinejoin="round" fontWeight="600">
        {ZONES.map((zone) => (
          <text key={zone.id} x={zone.x} y={zone.y + zone.depth / 2 + 2.6} fontSize={zone.kind === "scena" ? 2.5 : 2}>
            {zone.name}
          </text>
        ))}
      </g>
    </svg>
  );
}
