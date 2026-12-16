"use client";

import type { ReactNode, RefObject } from "react";
import { STATUS_LABEL } from "@/lib/labels";
import { ZONES } from "@/lib/mock-data";
import type { Incident, Zone } from "@/lib/types";
import type { MapLayers } from "./festival-scene";
import { groupPlace, incidentCount, levelOf, type IncidentGroup } from "./groups";
import { BubbleArt, bubbleSize, LEVEL_LABEL, LevelMark } from "./incident-bubble";
import { toWorld, type PlacedTeam } from "./layout";
import { endpoint, formatMeters, type TeamMovement } from "./movements";
import type { HoverTarget } from "./scene/markers";

// Bulele de incidente și etichetele hărții: DOM obișnuit (fontul și culorile aplicației), poziționate pe fiecare cadru de
// `LabelProjector` din scena 3D după atributele data-x/y/z. Nu importă three.

const CHIP =
  "whitespace-nowrap rounded border border-line bg-[var(--map-panel,var(--color-surface))] px-2 py-1 text-[12px] font-semibold leading-tight text-ink shadow-lg backdrop-blur-sm";

const isMedical = (zone: Zone) => zone.id.startsWith("medical");

function Anchor({ at, marker, yields, above, children }: { at: [number, number, number]; marker?: boolean; yields?: number; above?: boolean; children: ReactNode }) {
  return (
    <div data-x={at[0]} data-y={at[1]} data-z={at[2]} data-marker={marker ? "" : undefined} data-yields={yields} className="absolute left-0 top-0 will-change-transform" style={{ visibility: "hidden", zIndex: above ? 1 : undefined }}>
      {children}
    </div>
  );
}

/** O bulă: un incident sau mai multe apropiate. Click-ul îl tratează harta, după poziție; butonul e pentru tastatură. */
function Bubble({ group, chosen, hovered, compact, onSelect }: {
  group: IncidentGroup;
  chosen: Incident | null;
  hovered: boolean;
  compact: boolean;
  onSelect: (group: IncidentGroup) => void;
}) {
  const single = group.items.length === 1 ? group.items[0].incident : null;
  const named = chosen ?? single;
  const size = bubbleSize(group);
  // Un deget are nevoie de o țintă mai mare decât semnul.
  const target = Math.max(size, compact ? 44 : 30);
  const waiting = single && levelOf(single) === "critica" && (single.status === "raportat" || single.status === "analizat");
  const place = groupPlace(group.items);
  const title = named ? (named.triage?.type ?? "Neanalizat") : place;
  const detail = named ? `${LEVEL_LABEL[levelOf(named)]} · ${STATUS_LABEL[named.status]}` : incidentCount(group.items.length);
  return (
    <Anchor marker above={hovered || chosen !== null} at={toWorld(group.point[0], group.point[1], group.height)}>
      <button
        type="button"
        data-group={group.key}
        aria-label={single ? `${title}, ${detail}, ${place}` : `${place}: ${incidentCount(group.items.length)}, ${group.counts.critica} critice`}
        aria-pressed={chosen !== null}
        onClick={() => onSelect(group)}
        className="grid place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-accent"
        style={{ width: target, height: target }}
      >
        {waiting && <span aria-hidden className="absolute size-6 rounded-full bg-critical/60 motion-safe:animate-ping" />}
        <svg viewBox="0 0 44 44" aria-hidden width={size} height={size} className="relative overflow-visible drop-shadow-lg">
          <BubbleArt group={group} selected={chosen !== null} />
        </svg>
      </button>
      {(hovered || chosen) && (
        <div aria-hidden className="absolute bottom-full left-1/2 -translate-x-1/2 pb-1.5">
          <div className={`${CHIP} flex items-center gap-1.5`}>
            {named && <LevelMark level={levelOf(named)} className="size-3" />}
            {title}
            <span className="font-normal text-muted">{detail}</span>
          </div>
        </div>
      )}
    </Anchor>
  );
}

export function MapLabels({
  layerRef,
  compact,
  layers,
  groups,
  hoveredGroup,
  onSelectGroup,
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
  groups: IncidentGroup[];
  hoveredGroup: string | null;
  onSelectGroup: (group: IncidentGroup) => void;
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
  const teamLabels = layers.teams
    ? teams.filter(({ team }) => team.id === selectedTeamId || (hover?.kind === "team" && hover.id === team.id))
    : [];

  // Un singur chip pentru fiecare loc de sosire, cu toate echipele evidențiate care vin acolo.
  const arrivals = new Map<string, TeamMovement[]>();
  for (const item of layers.teams ? movements : []) {
    if (highlightedTeamIds.has(item.team.id)) arrivals.set(endpoint(item), [...(arrivals.get(endpoint(item)) ?? []), item]);
  }

  return (
    <div ref={layerRef} className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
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
      {groups.map((group) => {
        const chosen = group.items.find((item) => item.incident.id === selectedId);
        return (
          <Bubble
            key={group.key}
            group={group}
            chosen={chosen?.incident ?? null}
            hovered={group.key === hoveredGroup}
            compact={compact}
            onSelect={onSelectGroup}
          />
        );
      })}
      {[...arrivals].map(([place, items]) => (
        <Anchor key={`sosire-${place}`} at={toWorld(...items[0].points[items[0].points.length - 1], 0.4)}>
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
