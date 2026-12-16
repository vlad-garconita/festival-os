"use client";

import { MAP_SIZE, ZONES } from "@/lib/mock-data";
import { groupPlace, incidentCount, type IncidentGroup } from "./groups";
import { BubbleArt, bubbleSize } from "./incident-bubble";
import { PATH_EDGES, PATH_NODES, ROAD_WIDTH, type PlacedTeam } from "./layout";
import type { TeamMovement } from "./movements";
import { departmentCss, TeamBadge } from "./team-icons";

/**
 * Plan 2D (SVG) folosit când browserul nu are WebGL sau scena 3D nu pornește.
 * Aceleași zone, alei, echipe, trasee și incidente ca harta 3D, aceleași interacțiuni de bază.
 */
export function FestivalMap2D({
  groups,
  teams,
  movements,
  highlightedTeamIds,
  selectedId,
  focusZoneId,
  onSelectGroup,
  onSelectZone,
  onSelectTeam,
}: {
  groups: IncidentGroup[];
  teams: PlacedTeam[];
  movements: TeamMovement[];
  highlightedTeamIds: ReadonlySet<string>;
  selectedId: string | null;
  focusZoneId: string | null;
  onSelectGroup: (group: IncidentGroup) => void;
  onSelectZone: (id: string) => void;
  onSelectTeam: (id: string) => void;
}) {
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
          <text x={zone.x} y={zone.y + zone.depth / 2 + 2.6} textAnchor="middle" fill="var(--color-ink)" fontSize={zone.kind === "scena" ? 2.5 : 2} fontWeight="600">
            {zone.name}
          </text>
        </g>
      ))}
      {movements.map(({ team, points }) => {
        const [x, y] = points[points.length - 1];
        return (
          <g key={team.id} opacity={highlightedTeamIds.size > 0 && !highlightedTeamIds.has(team.id) ? 0.35 : 1} stroke={departmentCss(team.departmentId)} fill="none">
            <polyline points={points.map((point) => point.join(",")).join(" ")} strokeWidth="0.9" strokeLinejoin="round" strokeLinecap="round" />
            <circle cx={x} cy={y} r="2.6" strokeWidth="0.7" />
          </g>
        );
      })}
      {teams.map(({ team, point, slot }) => (
        <g
          key={team.id}
          role="button"
          tabIndex={0}
          aria-label={`${team.name}, echipă`}
          className="cursor-pointer"
          onClick={() => onSelectTeam(team.id)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onSelectTeam(team.id);
            }
          }}
        >
          <TeamBadge departmentId={team.departmentId} className="" x={point[0] - 2 + slot * 4.2} y={point[1] - 4} width={4} height={4} />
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
    </svg>
  );
}
