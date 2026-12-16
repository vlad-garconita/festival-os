"use client";

import type { ReactNode, RefObject } from "react";
import { elapsedSinceReport, formatDuration, parseTime } from "@/app/command-center/metrics";
import { useNow } from "@/app/command-center/use-now";
import { isActive } from "@/lib/dispatch/crews";
import { STATUS_LABEL } from "@/lib/labels";
import { ZONES } from "@/lib/mock-data";
import type { Incident, Team, Zone } from "@/lib/types";
import type { MapLayers } from "./festival-scene";
import { groupPlace, incidentCount, levelOf, type IncidentGroup } from "./groups";
import { BubbleArt, bubbleSize, LEVEL_LABEL, LevelMark } from "./incident-bubble";
import { toWorld, type MapPoint, type PlacedTeam } from "./layout";
import { endpoint, formatMeters, type TeamMovement, type TeamOnSite } from "./movements";
import { TeamBadge, TeamPin, type VisitState } from "./team-icons";

// Bulele de incidente, echipele și etichetele hărții: DOM obișnuit (fontul și culorile aplicației), poziționate pe fiecare cadru de
// `LabelProjector` din scena 3D după atributele data-x/y/z. Nu importă three.

const CHIP =
  "whitespace-nowrap rounded border border-line bg-[var(--map-panel,var(--color-surface))] px-2 py-1 text-[12px] font-semibold leading-tight text-ink shadow-lg backdrop-blur-sm";

const isMedical = (zone: Zone) => zone.id.startsWith("medical");

/** O echipă trimisă la un incident. */
export interface TeamVisit {
  team: Team;
  state: VisitState;
  since: string | null;
  faded: boolean;
}

interface AnchorProps {
  at: [number, number, number];
  marker?: boolean;
  /** cine cedează locul; vezi `LabelProjector` */
  yields?: number;
  /** se mută, dar nu se ascunde niciodată */
  keep?: boolean;
  /** deplasare fixă, în pixeli */
  shift?: readonly [number, number];
  /** câte echipe stau deasupra */
  head?: number;
  above?: boolean;
  children: ReactNode;
}

function Anchor({ at, marker, yields, keep, shift, head, above, children }: AnchorProps) {
  return (
    <div data-x={at[0]} data-y={at[1]} data-z={at[2]} data-marker={marker ? "" : undefined} data-yields={yields} data-keep={keep ? "" : undefined} data-dx={shift?.[0]} data-dy={shift?.[1]} data-head={head || undefined} className="absolute left-0 top-0 will-change-transform" style={{ visibility: "hidden", zIndex: above ? 1 : undefined }}>
      {children}
    </div>
  );
}

/** „fără răspuns de 4 min”, ca să știi pe cine să suni. */
export function visitText(state: VisitState, since: string | null, now: number | null) {
  if (state === "ajunsa") return "a ajuns";
  if (state === "confirmata") return "vine";
  const sent = parseTime(since);
  return sent === null || now === null ? "fără răspuns" : `fără răspuns de ${formatDuration(now - sent)}`;
}

interface PinProps {
  hovered: string | null;
  selectedTeamId: string | null;
  now: number | null;
  onSelectTeam: (id: string) => void;
}

function VisitingTeams({ visits, hovered, selectedTeamId, now, onSelectTeam }: PinProps & { visits: readonly TeamVisit[] }) {
  return (
    <div className="flex justify-center">
      {visits.map(({ team, state, since, faded }) => (
        <button
          key={team.id}
          type="button"
          data-team={team.id}
          aria-label={`${team.name}, ${visitText(state, since, now)}`}
          aria-pressed={team.id === selectedTeamId}
          onClick={() => onSelectTeam(team.id)}
          className={`relative -mx-px rounded-full drop-shadow-lg focus-visible:outline-2 focus-visible:outline-accent aria-pressed:ring-2 aria-pressed:ring-accent ${faded ? "opacity-45" : ""}`}
        >
          <TeamPin departmentId={team.departmentId} state={state} />
          {team.id === hovered && (
            <span aria-hidden className={`${CHIP} absolute bottom-full left-1/2 mb-1.5 w-max -translate-x-1/2`}>
              {team.name}
              <span className="ml-1.5 font-normal text-muted">{visitText(state, since, now)}</span>
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/** O bulă: un incident sau mai multe apropiate, cu echipele trimise acolo deasupra. Click-ul îl tratează harta, după poziție; butonul e pentru tastatură. */
function Bubble({ group, visits, pins, chosen, open, fresh, hovered, compact, onSelect }: {
  group: IncidentGroup;
  visits: readonly TeamVisit[];
  pins: PinProps;
  /** are un incident apărut în ultimele secunde */
  fresh: boolean;
  /** lista ei e deschisă */
  open: boolean;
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
  const place = groupPlace(group.items);
  const title = named ? (named.triage?.type ?? "Neanalizat") : place;
  const refused = single !== null && group.urgent > 0 && isActive(single);
  const urgent = group.urgent > 0 ? ` · ${group.urgent === 1 ? "1 critic" : `${group.urgent} critice`} fără echipă` : "";
  const detail = named ? `${LEVEL_LABEL[levelOf(named)]} · ${refused ? "echipa nu poate" : STATUS_LABEL[named.status]}` : `${incidentCount(group.total)}${urgent}`;
  // Doar cât e cursorul pe ea: unde se așteaptă de mult.
  const { now } = pins;
  const oldest = hovered && now !== null ? Math.max(...group.items.map((item) => elapsedSinceReport(item.incident, now) ?? 0)) : 0;
  const waited = oldest > 0 ? ` · ${single ? "de" : "cel mai vechi:"} ${formatDuration(oldest)}` : "";
  return (
    <Anchor marker head={visits.length} above={hovered || chosen !== null} at={toWorld(group.point[0], group.point[1], group.height)}>
      <button
        type="button"
        data-group={group.key}
        aria-label={single ? `${title}, ${detail}, ${place}` : `${place}: ${detail}`}
        aria-pressed={chosen !== null}
        onClick={() => onSelect(group)}
        className="grid place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-accent"
        style={{ width: target, height: target }}
      >
        {fresh && <span aria-hidden className="absolute rounded-full ring-3 ring-white" style={{ width: size + 8, height: size + 8 }} />}
        {single && group.urgent > 0 && <span aria-hidden className="absolute size-6 rounded-full bg-critical/60 motion-safe:animate-ping" />}
        <svg viewBox="0 0 44 44" aria-hidden width={size} height={size} className="relative overflow-visible drop-shadow-lg">
          <BubbleArt group={group} selected={open || chosen !== null} />
        </svg>
      </button>
      <div className="absolute bottom-full left-1/2 -translate-x-1/2">
        {(hovered || chosen) && (
          <div aria-hidden className={`${CHIP} mx-auto mb-1.5 flex w-max items-center gap-1.5`}>
            {named && <LevelMark level={levelOf(named)} className="size-3" />}
            {title}
            <span className="font-normal text-muted">
              {detail}
              {waited}
            </span>
          </div>
        )}
        <VisitingTeams visits={visits} {...pins} />
      </div>
    </Anchor>
  );
}

/** Insigna de la post (postul alocat, nu poziție GPS). Cele trimise se văd doar la incidentul lor; ștearsă = e la post, dar a refuzat sarcina. */
function TeamPost({ item, busy, selected, hovered, compact, onSelect }: {
  item: PlacedTeam;
  busy: boolean;
  selected: boolean;
  hovered: boolean;
  compact: boolean;
  onSelect: (id: string) => void;
}) {
  const { team, point, slot } = item;
  const size = (compact ? 34 : 30) + (selected ? 8 : 0);
  return (
    <Anchor yields={0.5} keep shift={[slot * (size + 2), -size / 2]} above={hovered} at={toWorld(point[0], point[1], 0.3)}>
      <button
        type="button"
        data-team={team.id}
        aria-label={`${team.name}, ${busy ? "ocupată" : "liberă, la post"}`}
        aria-pressed={selected}
        onClick={() => onSelect(team.id)}
        className="block rounded-full drop-shadow-lg focus-visible:outline-2 focus-visible:outline-accent"
        style={{ width: size, height: size }}
      >
        <TeamBadge departmentId={team.departmentId} className={`size-full ${busy ? "opacity-40 grayscale" : ""}`} />
      </button>
      {hovered && (
        <div aria-hidden className="absolute bottom-full left-1/2 w-max -translate-x-1/2 pb-1.5">
          <div className={CHIP}>
            {team.name}
            <span className="ml-1.5 font-normal text-muted">{busy ? "ocupată" : "liberă"}</span>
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
  openGroup,
  hovered,
  onSelectGroup,
  teams,
  busyTeamIds,
  newIds,
  onSelectTeam,
  movements,
  onSite,
  highlightedTeamIds,
  selectedId,
  selectedTeamId,
  selectedZone,
  focusZone,
}: {
  layerRef: RefObject<HTMLDivElement | null>;
  compact: boolean;
  layers: MapLayers;
  groups: IncidentGroup[];
  /** bula cu lista deschisă */
  openGroup: string | null;
  /** cheia bulei sau id-ul echipei de sub cursor */
  hovered: string | null;
  onSelectGroup: (group: IncidentGroup) => void;
  teams: PlacedTeam[];
  busyTeamIds: ReadonlySet<string>;
  newIds: ReadonlySet<string> | undefined;
  onSelectTeam: (id: string) => void;
  movements: TeamMovement[];
  onSite: TeamOnSite[];
  highlightedTeamIds: ReadonlySet<string>;
  selectedId: string | null;
  selectedTeamId: string | null;
  selectedZone: Zone | null;
  focusZone: Zone | null;
}) {
  const now = useNow();
  const highlighted = new Set([selectedZone?.id, focusZone?.id]);
  const zoneLabels = layers.labels ? ZONES.filter((zone) => !highlighted.has(zone.id) && (!compact || zone.kind !== "zona" || isMedical(zone))) : [];

  // Echipele trimise, pe incidentul lor. Dacă incidentul e ascuns de un filtru, rămân la capătul traseului.
  const visits = new Map<string, { at: MapPoint; items: TeamVisit[] }>();
  const visit = (incidentId: string, at: MapPoint, team: Team, state: VisitState, since: string | null) => {
    const faded = highlightedTeamIds.size > 0 && !highlightedTeamIds.has(team.id);
    visits.set(incidentId, { at, items: [...(visits.get(incidentId)?.items ?? []), { team, state, since, faded }] });
  };
  if (layers.teams) {
    for (const { incidentId, points, team, confirmed, since } of movements) visit(incidentId, points[points.length - 1], team, confirmed ? "confirmata" : "trimisa", since);
    for (const { incidentId, point, team } of onSite) visit(incidentId, point, team, "ajunsa", null);
  }
  const sent = new Set([...movements, ...onSite].map((item) => item.team.id));
  const pins: PinProps = { hovered, selectedTeamId, now, onSelectTeam };
  const drawn = new Set(groups.flatMap((group) => group.items.map((item) => item.incident.id)));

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
            visits={group.items.flatMap((item) => visits.get(item.incident.id)?.items ?? [])}
            pins={pins}
            fresh={newIds !== undefined && newIds.size > 0 && group.items.some((item) => newIds.has(item.incident.id))}
            chosen={chosen?.incident ?? null}
            open={group.key === openGroup}
            hovered={group.key === hovered}
            compact={compact}
            onSelect={onSelectGroup}
          />
        );
      })}
      {[...visits]
        .filter(([incidentId]) => !drawn.has(incidentId))
        .map(([incidentId, { at, items }]) => (
          <Anchor key={`echipe-${incidentId}`} at={toWorld(at[0], at[1], 0.4)}>
            <VisitingTeams visits={items} {...pins} />
          </Anchor>
        ))}
      {layers.teams &&
        // o echipă trimisă apare o singură dată, la incidentul ei
        teams.filter(({ team }) => !sent.has(team.id)).map((item) => (
          <TeamPost
            key={item.team.id}
            item={item}
            busy={busyTeamIds.has(item.team.id)}
            selected={item.team.id === selectedTeamId}
            hovered={item.team.id === hovered}
            compact={compact}
            onSelect={onSelectTeam}
          />
        ))}
      {[...arrivals].map(([place, items]) => (
        <Anchor key={`sosire-${place}`} at={toWorld(...items[0].points[items[0].points.length - 1], 0.4)}>
          {/* spațiul de sus ține chipul sub bula incidentului */}
          <div style={{ paddingTop: `${items.length * 1.25 + 4.5}rem` }}>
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
    </div>
  );
}
