"use client";

import type { ReactNode, RefObject } from "react";
import { SEVERITY_COLOR, SEVERITY_LABEL, STATUS_LABEL } from "@/lib/labels";
import { ZONES } from "@/lib/mock-data";
import type { Zone } from "@/lib/types";
import type { MapLayers } from "./festival-scene";
import { incidentMarkerSize, markerHeight, toWorld, type PlacedIncident, type PlacedTeam } from "./layout";
import { formatMeters, type TeamMovement } from "./movements";
import type { HoverTarget } from "./scene/markers";

// Etichetele hărții: DOM obișnuit (fontul și culorile aplicației), poziționate pe fiecare cadru de
// `LabelProjector` din scena 3D după atributele data-x/y/z. Nu importă three.

const CHIP =
  "whitespace-nowrap rounded border border-line bg-[var(--map-panel,var(--color-surface))] px-2 py-1 text-[12px] font-semibold leading-tight text-ink shadow-lg backdrop-blur-sm";

const isMedical = (zone: Zone) => zone.id.startsWith("medical");

function Anchor({ at, marker, yields, children }: { at: [number, number, number]; marker?: boolean; yields?: number; children: ReactNode }) {
  return (
    <div data-x={at[0]} data-y={at[1]} data-z={at[2]} data-marker={marker ? "" : undefined} data-yields={yields} className="absolute left-0 top-0 will-change-transform" style={{ visibility: "hidden" }}>
      {children}
    </div>
  );
}

export function MapLabels({
  layerRef,
  compact,
  layers,
  incidents,
  teams,
  movements,
  highlightedTeamIds,
  selectedId,
  selectedTeamId,
  selectedZone,
  focusZone,
  hover,
}: {
  layerRef: RefObject<HTMLDivElement | null>;
  compact: boolean;
  layers: MapLayers;
  incidents: PlacedIncident[];
  teams: PlacedTeam[];
  movements: TeamMovement[];
  highlightedTeamIds: ReadonlySet<string>;
  selectedId: string | null;
  selectedTeamId: string | null;
  selectedZone: Zone | null;
  focusZone: Zone | null;
  hover: HoverTarget;
}) {
  const highlighted = new Set([selectedZone?.id, focusZone?.id]);
  const zoneLabels = layers.labels ? ZONES.filter((zone) => !highlighted.has(zone.id) && (!compact || zone.kind !== "zona" || isMedical(zone))) : [];
  const incidentLabels = layers.incidents
    ? incidents.filter(({ incident }) => incident.id === selectedId || (hover?.kind === "incident" && hover.id === incident.id))
    : [];
  const teamLabels = layers.teams
    ? teams.filter(({ team }) => team.id === selectedTeamId || (hover?.kind === "team" && hover.id === team.id))
    : [];

  // Un singur chip pentru fiecare loc de sosire, cu toate echipele evidențiate care vin acolo.
  const arrivals = new Map<string, TeamMovement[]>();
  for (const item of layers.teams ? movements : []) {
    if (highlightedTeamIds.has(item.team.id)) arrivals.set(item.incidentId, [...(arrivals.get(item.incidentId) ?? []), item]);
  }

  return (
    <div ref={layerRef} aria-hidden className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
      {zoneLabels.map((zone) => (
        <Anchor key={zone.id} yields={zone.kind === "scena" ? 1 : isMedical(zone) ? 2 : 3} at={toWorld(zone.x, zone.y + zone.depth / 2 + 0.8, 0.3)}>
          <div
            className={`whitespace-nowrap rounded-sm px-1.5 py-0.5 font-semibold uppercase leading-none tracking-wide ${
              zone.kind === "scena" ? "bg-night text-[12px] text-ink" : "bg-night text-[11px] text-ink"
            }`}
          >
            {zone.name}
          </div>
        </Anchor>
      ))}
      {focusZone && (
        <Anchor at={toWorld(focusZone.x, focusZone.y + focusZone.depth / 2 + 0.8, 0.3)}>
          <div className={`${CHIP} uppercase tracking-wide text-accent`}>Postul tău · {focusZone.name}</div>
        </Anchor>
      )}
      {selectedZone && selectedZone.id !== focusZone?.id && (
        <Anchor at={toWorld(selectedZone.x, selectedZone.y + selectedZone.depth / 2 + 0.8, 0.3)}>
          <div className={`${CHIP} uppercase tracking-wide`} style={{ color: "var(--color-accent-strong)" }}>
            {selectedZone.name}
          </div>
        </Anchor>
      )}
      {incidentLabels.map((item) => {
        const { incident, point } = item;
        const severity = incident.triage?.severity ?? null;
        const height = markerHeight(item) + incidentMarkerSize(severity, incident.id === selectedId) + 1.6;
        return (
          <Anchor key={incident.id} marker at={toWorld(point[0], point[1], height)}>
            <div className={CHIP}>
              <span
                className="mr-1.5 inline-block size-2 rotate-45 align-middle"
                style={{ background: severity ? SEVERITY_COLOR[severity] : "var(--color-low)" }}
              />
              {incident.triage?.type ?? "Neanalizat"}
              <span className="ml-1.5 font-normal text-muted">
                {severity ? SEVERITY_LABEL[severity] : "fără analiză"} · {STATUS_LABEL[incident.status]}
              </span>
            </div>
          </Anchor>
        );
      })}
      {[...arrivals].map(([incidentId, items]) => (
        <Anchor key={`sosire-${incidentId}`} at={toWorld(...items[0].points[items[0].points.length - 1], 0.4)}>
          {/* spațiul de sus ține chipul sub vârful pinului */}
          <div style={{ paddingTop: `${items.length * 1.25 + 2.25}rem` }}>
            <div className={CHIP}>
              {items.map(({ team, meters }) => (
                <div key={team.id} className="leading-5">
                  {team.name}
                  <span className="ml-1.5 font-normal text-muted">{formatMeters(meters)}</span>
                </div>
              ))}
            </div>
          </div>
        </Anchor>
      ))}
      {teamLabels.map(({ team, point }) => (
        <Anchor key={team.id} at={toWorld(point[0], point[1], 0.3)}>
          {/* deasupra insignei, care are mărime fixă în pixeli */}
          <div className="pb-28">
            <div className={CHIP}>
              {team.name}
              <span className="ml-1.5 font-normal text-muted">post alocat</span>
            </div>
          </div>
        </Anchor>
      ))}
    </div>
  );
}
