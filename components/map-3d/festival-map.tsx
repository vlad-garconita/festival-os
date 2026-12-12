"use client";

import { MAP_SIZE, ZONES } from "@/lib/mock-data";
import { SEVERITY_COLOR } from "@/lib/labels";
import type { Incident } from "@/lib/types";

export interface FestivalMapProps {
  incidents: Incident[];
  selectedId: string | null;
  onSelect: (incidentId: string) => void;
}

export function FestivalMap({ incidents, selectedId, onSelect }: FestivalMapProps) {
  const open = incidents.filter((incident) => incident.status !== "rezolvat");

  return (
    <svg
      viewBox={`0 0 ${MAP_SIZE.width} ${MAP_SIZE.depth}`}
      role="group"
      aria-label="Harta festivalului"
      className="h-full w-full"
    >
      <path
        d="M50 56 V20 M50 34 H84 M50 34 H16 M24 57 V34 M90 46 H76 M50 49 H24"
        fill="none"
        stroke="var(--color-surface)"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {ZONES.map((zone) => (
        <g key={zone.id}>
          <rect
            x={zone.x - zone.width / 2}
            y={zone.y - zone.depth / 2}
            width={zone.width}
            height={zone.depth}
            rx={zone.kind === "intrare" ? 2.5 : 0.8}
            fill={zone.kind === "scena" ? "var(--color-raised)" : "var(--color-surface)"}
            stroke="var(--color-line)"
            strokeWidth="0.3"
          />
          <text
            x={zone.x}
            y={zone.y + zone.depth / 2 + 2.6}
            textAnchor="middle"
            fill="var(--color-ink)"
            fontSize={zone.kind === "scena" ? 2.5 : 2}
            fontWeight="600"
          >
            {zone.name}
          </text>
        </g>
      ))}
      {open.map((incident) => {
        const zone = ZONES.find((item) => item.id === incident.zoneId);
        if (!zone) return null;
        const inZone = open.filter((item) => item.zoneId === incident.zoneId);
        const x = zone.x + (inZone.indexOf(incident) - (inZone.length - 1) / 2) * 4;
        const y = zone.y;
        const color = incident.triage ? SEVERITY_COLOR[incident.triage.severity] : "var(--color-low)";
        const selected = incident.id === selectedId;
        return (
          <g
            key={incident.id}
            role="button"
            tabIndex={0}
            aria-label={`${incident.triage?.type ?? "Incident"}, ${zone.name}`}
            aria-pressed={selected}
            className="cursor-pointer"
            onClick={() => onSelect(incident.id)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelect(incident.id);
              }
            }}
          >
            <circle cx={x} cy={y} r="3" fill="transparent" />
            {selected && <circle cx={x} cy={y} r="2.1" fill="none" stroke="var(--color-ink)" strokeWidth="0.4" />}
            <circle cx={x} cy={y} r="1.3" fill={color} />
          </g>
        );
      })}
    </svg>
  );
}
