"use client";

import dynamic from "next/dynamic";
import { Component, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent, type ReactNode, type RefObject } from "react";
import { teamWorkload } from "@/app/command-center/metrics";
import { eventsByIncident, isUncovered } from "@/lib/dispatch/crews";
import type { OpsEvent } from "@/lib/field/events";
import { TEAMS } from "@/lib/mock-data";
import type { Incident } from "@/lib/types";
import type { CrowdDensitySource } from "./crowd-density";
import { FestivalMap2D } from "./festival-map-2d";
import type { MapLayers, UserLocation } from "./festival-scene";
import {
  canSeparate,
  groupIncidents,
  isFiltering,
  matchesFilter,
  NO_FILTER,
  type IncidentGroup,
  type MapFilter,
  type MapView,
} from "./groups";
import { placeIncidents, placeTeams, routeBetweenZones, ZONE_BY_ID, type MapPoint } from "./layout";
import { MapFilters } from "./map-filters";
import {
  CameraControls,
  GroupPanel,
  LayerToolbar,
  type CrowdLegend,
  MapLegend,
  MapSearch,
  TeamPanel,
  UnlocatedIncidents,
  ZonePanel,
  type SearchResult,
} from "./map-overlay";
import { formatMeters, teamMovements, teamsOnSite } from "./movements";
import { MapLabels } from "./map-labels";
import type { CameraCommands, ViewMode } from "./scene/camera-rig";
import { readTheme, type MapTheme } from "./theme";

// =====================================================================================
// Harta 3D a festivalului, o singură componentă montată în Command Center (desktop)
// și în Field App (mobile). Primește incidentele live din `useIncidents()` prin props;
// nu deschide alt canal Realtime și nu are date proprii despre incidente sau echipe.
// =====================================================================================

export interface FestivalMapProps {
  /** din lib/types.ts, vin live din Supabase prin `useIncidents()` */
  incidents: Incident[];
  selectedId: string | null;
  onSelect: (incidentId: string) => void;
  /** zona echipei: camera se centrează acolo, iar traseele pornesc de acolo */
  focusZoneId?: string | null;
  onSelectZone?: (zoneId: string) => void;
  /** jurnalul operațional; cu el, harta arată traseele echipelor aflate pe drum */
  events?: OpsEvent[];
  /** echipa acestui telefon: traseul ei pornește din `userLocation`, dacă o știm */
  ownTeamId?: string | null;
  /** poziția telefonului; când apare, camera merge acolo */
  userLocation?: UserLocation | null;
  /** "mobile" = controale touch, mai puține detalii */
  variant?: "desktop" | "mobile";
  className?: string;
  /** filtrul hărții, când îl folosește și pagina (ex. lista de lângă hartă); fără el, harta îl ține singură */
  filter?: MapFilter;
  onFilterChange?: (filter: MapFilter) => void;
  /** ce se mărește la „Ecran complet”, când harta are panouri lângă ea; implicit doar harta */
  fullscreenRef?: RefObject<HTMLElement | null>;
  /** incidente apărute acum: bula lor primește un inel alb */
  newIds?: ReadonlySet<string>;
  /** un strat de căldură calculat din date reale (ex. riscul pe zone, în Audit); fără el, harta nu are așa ceva */
  heat?: { source: CrowdDensitySource; layerLabel: string; banner: string | null; legend: CrowdLegend };
}

const FestivalScene = dynamic(() => import("./festival-scene").then((module) => module.FestivalScene), {
  ssr: false,
  loading: () => <MapLoading />,
});

type Selection = { kind: "zone"; id: string } | { kind: "team"; id: string } | { kind: "group"; key: string; ids: ReadonlySet<string> } | null;

/** Până la prima măsurătoare a camerei. */
const FIRST_VIEW: MapView = { zoom: 8, polar: 0.96, azimuth: 0.42 };
/** Planul 2D nu se mărește: bulele se grupează ca la o hartă de vreo 800 de pixeli, văzută de sus. */
const FLAT_VIEW: MapView = { zoom: 8, polar: 0, azimuth: 0 };
/** De la câte incidente apar filtrele: la câteva ar ocupa degeaba locul. */
const FILTERS_FROM = 6;
/** Cât se poate mișca degetul fără ca apăsarea să devină tragere, în pixeli. */
const TAP_SLOP = 8;

const DEFAULT_LAYERS: MapLayers = { incidents: true, teams: true, labels: true, crowd: false };

export function FestivalMap({
  incidents,
  selectedId,
  onSelect,
  focusZoneId = null,
  onSelectZone,
  events,
  ownTeamId = null,
  userLocation = null,
  variant = "desktop",
  className = "",
  filter: pageFilter,
  onFilterChange,
  fullscreenRef,
  newIds,
  heat,
}: FestivalMapProps) {
  const compact = variant === "mobile";
  const rootRef = useRef<HTMLDivElement | null>(null);
  const commandsRef = useRef<CameraCommands>(null);
  const compassRef = useRef<HTMLSpanElement>(null);
  const scaleRef = useRef<HTMLSpanElement>(null);
  const labelLayerRef = useRef<HTMLDivElement>(null);

  // Tema se citește o dată de pe elementul hărții, ca să prindă tokenurile paginii (tokens.css + suprascrierile locale).
  const [theme, setTheme] = useState<MapTheme | null>(null);
  const attachRoot = useCallback((element: HTMLDivElement | null) => {
    rootRef.current = element;
    if (!element) return;
    setTheme((current) => current ?? readTheme(element));
  }, []);

  const webgl = useSyncExternalStore(subscribeNothing, detectWebGL, () => null);
  const reducedMotion = useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false);
  const canFullscreen = useSyncExternalStore(subscribeNothing, () => document.fullscreenEnabled === true, () => false);
  const fullscreen = useSyncExternalStore(
    subscribeFullscreen,
    () => document.fullscreenElement !== null && document.fullscreenElement === (fullscreenRef ?? rootRef).current,
    () => false,
  );

  const [mode, setMode] = useState<ViewMode>("3d");
  const [layers, setLayers] = useState<MapLayers>(() => (heat ? { ...DEFAULT_LAYERS, crowd: true } : DEFAULT_LAYERS));
  const [selection, setSelection] = useState<Selection>(null);
  const [sceneFailed, setSceneFailed] = useState(false);
  const [view, setView] = useState(FIRST_VIEW);
  /** cheia bulei sau id-ul echipei de sub cursor */
  const [hovered, setHovered] = useState<string | null>(null);
  const pressed = useRef<{ x: number; y: number } | null>(null);
  const [ownFilter, setOwnFilter] = useState(NO_FILTER);
  const filter = pageFilter ?? ownFilter;
  const setFilter = onFilterChange ?? setOwnFilter;
  const show2D = webgl === false || sceneFailed;

  // ---- date derivate (incidentele reale → marcaje; echipele → postul alocat) ----
  const { placed, unlocated } = useMemo(() => placeIncidents(incidents), [incidents]);
  const placedTeams = useMemo(() => placeTeams(TEAMS), []);
  const workload = useMemo(() => teamWorkload(TEAMS, incidents, events), [incidents, events]);

  const ownPoint = userLocation?.point ?? null;
  const movements = useMemo(
    () => (events ? teamMovements(placed, placedTeams, events, ownTeamId && ownPoint ? { teamId: ownTeamId, point: ownPoint } : null) : []),
    [events, placed, placedTeams, ownTeamId, ownPoint],
  );

  const onSite = useMemo(() => (events ? teamsOnSite(placed, placedTeams, events) : []), [events, placed, placedTeams]);

  const busyTeamIds = useMemo(() => new Set(workload.filter((item) => item.busy).map((item) => item.team.id)), [workload]);
  const uncovered = useMemo(() => {
    const log = eventsByIncident(events ?? []);
    return (incident: Incident) => isUncovered(incident, log.get(incident.id));
  }, [events]);

  // Filtrul se aplică doar la desenare: echipele ocupate și traseele se calculează din toate incidentele.
  // Incidentul ales rămâne pe hartă chiar dacă filtrul l-ar ascunde.
  const groups = useMemo(() => {
    if (!layers.incidents && !show2D) return [];
    const shown = placed.filter(({ incident }) => incident.id === selectedId || matchesFilter(incident, filter));
    return groupIncidents(shown, show2D ? FLAT_VIEW : view, uncovered);
  }, [placed, uncovered, filter, selectedId, layers.incidents, show2D, view]);
  const open = useMemo(() => [...placed.map((item) => item.incident), ...unlocated], [placed, unlocated]);

  const focusZone = (focusZoneId && ZONE_BY_ID.get(focusZoneId)) || null;
  const selectedZone = selection?.kind === "zone" ? (ZONE_BY_ID.get(selection.id) ?? null) : null;
  const selectedTeam = selection?.kind === "team" ? (TEAMS.find((team) => team.id === selection.id) ?? null) : null;
  const selectedPlaced = placed.find((item) => item.incident.id === selectedId) ?? null;

  // Traseele care ies în evidență: echipa aleasă, altfel echipele incidentului ales, altfel echipa telefonului.
  const highlightedTeamIds = useMemo(() => {
    const ids = (match: (item: (typeof movements)[number]) => boolean) => movements.filter(match).map((item) => item.team.id);
    const teamId = selectedTeam?.id;
    const groups = teamId ? [ids((item) => item.team.id === teamId)] : [ids((item) => item.incidentId === selectedId), ids((item) => item.team.id === ownTeamId)];
    return new Set(groups.find((group) => group.length > 0) ?? []);
  }, [movements, selectedTeam, selectedId, ownTeamId]);
  // Echipa are deja traseul ei spre incidentul ales: al doilea, de la același post, ar fi doar dublură.
  const ownMovementShown =
    layers.teams && !selectedZone && !selectedTeam && movements.some((item) => item.team.id === ownTeamId && item.incidentId === selectedId);

  const routeTarget = selectedZone?.id ?? selectedTeam?.zoneId ?? selectedPlaced?.zone.id ?? null;
  const exactTarget = !selectedZone && !selectedTeam && selectedPlaced?.exact ? selectedPlaced.point : null;
  const route = useMemo<MapPoint[] | null>(
    () => {
      const path = focusZone && routeTarget && !ownMovementShown ? routeBetweenZones(focusZone.id, routeTarget) : null;
      // Ultimul segment duce până la pin, nu doar până la intrarea în zonă.
      return path && exactTarget ? [...path, exactTarget] : path;
    },
    [focusZone, routeTarget, exactTarget, ownMovementShown],
  );
  // Fără un incident ales, telefonul unei echipe trimise undeva arată tot drumul ei, o dată pentru fiecare incident.
  const ownMovement = selectedId === null ? movements.find((item) => item.team.id === ownTeamId) : undefined;
  const ownRouteKey = ownMovement ? ownMovement.points.join(";") : null;
  const ownRoute = useMemo<MapPoint[] | null>(
    () => ownRouteKey?.split(";").map((point) => point.split(",").map(Number) as unknown as MapPoint) ?? null,
    [ownRouteKey],
  );
  // Deschisă cu un incident deja ales, harta pornește de la el, nu de la postul echipei.
  const [initialFocus] = useState<MapPoint | null>(() => selectedPlaced?.point ?? (focusZone ? [focusZone.x, focusZone.y] : null));

  // ---- camera urmează selecția venită din afara hărții (listă, detalii) ----
  const lastSelectedId = useRef(selectedId);
  useEffect(() => {
    if (selectedId === lastSelectedId.current) return;
    lastSelectedId.current = selectedId;
    const target = placed.find((item) => item.incident.id === selectedId);
    if (target) commandsRef.current?.flyTo(target.point, target.exact ? 5 : 2.2);
  }, [selectedId, placed]);

  const lastFocusId = useRef(focusZoneId);
  useEffect(() => {
    if (focusZoneId === lastFocusId.current) return;
    lastFocusId.current = focusZoneId;
    const zone = focusZoneId ? ZONE_BY_ID.get(focusZoneId) : null;
    if (zone) commandsRef.current?.flyTo([zone.x, zone.y], 2.4);
  }, [focusZoneId]);

  // Doar prima poziție mută camera; apoi omul poate muta harta cât timp punctul se actualizează.
  const locatedOnce = useRef(false);
  useEffect(() => {
    if (!userLocation) locatedOnce.current = false;
    else if (!locatedOnce.current) {
      locatedOnce.current = true;
      commandsRef.current?.flyTo(userLocation.point, 8);
    }
  }, [userLocation]);

  // ---- acțiuni ----
  const selectIncident = useCallback(
    (id: string) => {
      // Lista unei bule rămâne deschisă, ca să poți lua incidentele pe rând. Pe telefon ar acoperi harta.
      setSelection((current) => (current?.kind === "group" && !compact ? current : null));
      onSelect(id);
    },
    [onSelect, compact],
  );
  const selectGroup = useCallback(
    (group: IncidentGroup) => {
      if (group.items.length === 1) {
        setSelection(null);
        onSelect(group.items[0].incident.id);
        return;
      }
      // Harta stă pe loc: lista răspunde imediat, iar mărirea e un buton în ea.
      setSelection({ kind: "group", key: group.key, ids: new Set(group.items.map((item) => item.incident.id)) });
    },
    [onSelect],
  );
  const selectZone = useCallback(
    (id: string) => {
      setSelection({ kind: "zone", id });
      onSelectZone?.(id);
    },
    [onSelectZone],
  );
  const selectTeam = useCallback((id: string) => setSelection({ kind: "team", id }), []);
  const clearSelection = useCallback(() => setSelection(null), []);

  function pickSearchResult(result: SearchResult) {
    if (result.kind === "zone") {
      selectZone(result.id);
      const zone = ZONE_BY_ID.get(result.id);
      if (zone) commandsRef.current?.flyTo([zone.x, zone.y], 2.6);
    } else if (result.kind === "incident") {
      selectIncident(result.id);
      const target = placed.find((item) => item.incident.id === result.id);
      if (target) commandsRef.current?.flyTo(target.point, 2.6);
    } else {
      selectTeam(result.id);
      const target = placedTeams.find((item) => item.team.id === result.id);
      if (target) commandsRef.current?.flyTo(target.point, 3);
    }
  }

  /**
   * Bula sau echipa de sub deget, bulele primele. Nu prind singure evenimentele, ca harta să poată fi trasă
   * și mărită și când gestul începe pe ele.
   */
  function markerAt(x: number, y: number) {
    const layer = labelLayerRef.current;
    for (const element of layer ? [...layer.querySelectorAll<HTMLElement>("[data-group]"), ...layer.querySelectorAll<HTMLElement>("[data-team]")] : []) {
      const box = element.getBoundingClientRect();
      if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom && element.checkVisibility({ visibilityProperty: true })) {
        return element.dataset;
      }
    }
    return null;
  }

  function trackHover(event: PointerEvent) {
    if (event.pointerType === "mouse" && event.buttons === 0) {
      const marker = markerAt(event.clientX, event.clientY);
      setHovered(marker?.group ?? marker?.team ?? null);
    }
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void (fullscreenRef ?? rootRef).current?.requestFullscreen();
  }

  const ready = theme !== null && webgl !== null;

  let panel: ReactNode = null;
  if (selection?.kind === "group") {
    const items = placed.filter(({ incident }) => selection.ids.has(incident.id) && (incident.id === selectedId || matchesFilter(incident, filter)));
    panel = (
      <GroupPanel
        items={items}
        onZoom={!show2D && canSeparate({ items }) ? () => commandsRef.current?.fit(items.map((item) => item.point)) : null}
        selectedId={selectedId}
        onSelectIncident={selectIncident}
        onClose={clearSelection}
        compact={compact}
      />
    );
  } else if (selectedZone) {
    panel = (
      <ZonePanel
        zone={selectedZone}
        incidents={incidents}
        teams={TEAMS.filter((team) => team.zoneId === selectedZone.id)}
        routeFromPost={route !== null}
        isPost={selectedZone.id === focusZone?.id}
        onSelectIncident={selectIncident}
        onSelectTeam={selectTeam}
        onClose={clearSelection}
        compact={compact}
      />
    );
  } else if (selectedTeam) {
    const load = workload.find((item) => item.team.id === selectedTeam.id);
    const movement = movements.find((item) => item.team.id === selectedTeam.id);
    const arrived = onSite.find((item) => item.team.id === selectedTeam.id);
    const site = arrived && placed.find((item) => item.incident.id === arrived.incidentId);
    const destination = movement && placed.find((item) => item.incident.id === movement.incidentId);
    const activeIds = new Set(load?.activeIncidentIds ?? []);
    panel = (
      <TeamPanel
        team={selectedTeam}
        busy={busyTeamIds.has(selectedTeam.id)}
        since={movement && !movement.confirmed ? movement.since : null}
        heading={movement && destination ? `${movement.confirmed ? "Pe drum" : "Trimisă, fără răspuns,"} spre ${destination.zone.name}, ${formatMeters(movement.meters)}` : site ? `A ajuns la ${site.zone.name}` : null}
        activeIncidents={incidents.filter((incident) => activeIds.has(incident.id))}
        onSelectIncident={selectIncident}
        onShowPost={() => selectZone(selectedTeam.zoneId)}
        onClose={clearSelection}
        compact={compact}
      />
    );
  }

  return (
    <div
      ref={attachRoot}
      role="region"
      aria-label="Harta 3D a festivalului"
      data-map="festival-3d"
      className={`@container relative h-full w-full overflow-hidden select-none ${
        compact ? "" : "rounded-lg border border-line bg-night/40"
      } ${fullscreen ? "bg-night" : ""} ${className}`}
      onKeyDown={(event) => {
        if (event.target instanceof HTMLInputElement) return;
        if (event.key === "+" || event.key === "=") commandsRef.current?.zoomBy(1.8);
        else if (event.key === "-") commandsRef.current?.zoomBy(1 / 1.8);
        else if (event.key === "0") commandsRef.current?.reset();
      }}
    >
      {!ready ? (
        <MapLoading />
      ) : show2D ? (
        <div className="absolute inset-0 p-3 pb-14 pt-14">
          <FestivalMap2D
            groups={groups}
            teams={placedTeams}
            busyTeamIds={busyTeamIds}
            movements={movements}
            onSite={onSite}
            highlightedTeamIds={highlightedTeamIds}
            selectedId={selectedId}
            focusZoneId={focusZoneId}
            onSelectGroup={selectGroup}
            onSelectZone={selectZone}
            onSelectTeam={selectTeam}
          />
        </div>
      ) : (
        <SceneBoundary onError={() => setSceneFailed(true)}>
          <div
            className={`absolute inset-0 touch-none ${hovered ? "[&_canvas]:cursor-pointer" : ""}`}
            onPointerDownCapture={(event) => {
              pressed.current = { x: event.clientX, y: event.clientY };
            }}
            onPointerMoveCapture={trackHover}
            onPointerLeave={() => setHovered(null)}
            onClickCapture={(event) => {
              const start = pressed.current;
              if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_SLOP) return;
              const marker = markerAt(event.clientX, event.clientY);
              if (!marker) return;
              event.stopPropagation();
              const group = groups.find((item) => item.key === marker.group);
              if (group) selectGroup(group);
              else if (marker.team) selectTeam(marker.team);
            }}
          >
            <FestivalScene
              theme={theme}
              lowDetail={compact}
              touch={compact}
              animate={!reducedMotion}
              mode={mode}
              layers={layers}
              movements={movements}
              highlightedTeamIds={highlightedTeamIds}
              selectedZone={selectedZone}
              focusZone={focusZone}
              initialFocus={initialFocus}
              route={route}
              ownRoute={ownRoute}
              crowdSource={layers.crowd && heat ? heat.source : null}
              commandsRef={commandsRef}
              compassRef={compassRef}
              scaleRef={scaleRef}
              userLocation={userLocation}
              labelLayerRef={labelLayerRef}
              onView={setView}
              onSelectZone={selectZone}
              onClearSelection={clearSelection}
            />
          </div>
          <MapLabels
            layerRef={labelLayerRef}
            compact={compact}
            layers={layers}
            groups={groups}
            openGroup={selection?.kind === "group" ? selection.key : null}
            hovered={hovered}
            onSelectGroup={selectGroup}
            teams={placedTeams}
            busyTeamIds={busyTeamIds}
            newIds={newIds}
            onSelectTeam={selectTeam}
            movements={movements}
            onSite={onSite}
            highlightedTeamIds={highlightedTeamIds}
            selectedId={selectedId}
            selectedTeamId={selectedTeam?.id ?? null}
            selectedZone={selectedZone}
            focusZone={focusZone}
          />
        </SceneBoundary>
      )}

      {ready && (
        <>
          {/* sus: căutare și straturi, apoi filtrele */}
          <div className="pointer-events-none absolute inset-x-2 top-2 z-40 flex flex-wrap items-start gap-2 @md:inset-x-3 @md:top-3">
            <div className="pointer-events-auto">
              <MapSearch incidents={incidents} teams={TEAMS} onPick={pickSearchResult} compact={compact} />
            </div>
            {!show2D && (
              <div className="pointer-events-auto">
                <LayerToolbar
                  layers={layers}
                  compact={compact}
                  crowdLabel={heat?.layerLabel}
                  onToggle={(key) => setLayers((current) => ({ ...current, [key]: !current[key] }))}
                />
              </div>
            )}
            {(open.length >= FILTERS_FROM || isFiltering(filter)) && <MapFilters incidents={open} filter={filter} onChange={setFilter} compact={compact} />}
          </div>

          {/* sus-centru: avertismente despre natura datelor */}
          <div className={`pointer-events-none absolute inset-x-0 z-30 flex flex-col items-center gap-1.5 px-14 ${show2D ? "bottom-3" : "top-24 @md:top-26"}`}>
            {show2D && (
              <p className="pointer-events-auto rounded-md border border-line bg-[var(--map-panel,var(--color-surface))] px-2.5 py-1 text-[12px] text-muted">
                Plan 2D: browserul nu poate afișa harta 3D.
              </p>
            )}
            {layers.crowd && !show2D && heat?.banner && (
              <p className="pointer-events-auto rounded-md border border-accent/40 bg-[var(--map-panel,var(--color-surface))] px-2.5 py-1 text-[12px] font-semibold text-accent">{heat.banner}</p>
            )}
          </div>

          {/* panoul contextual */}
          {panel && (
            <div
              className={`pointer-events-none absolute z-40 flex ${
                compact
                  ? "inset-x-2 bottom-14 top-[38%] items-end"
                  : "inset-x-2 bottom-14 top-[38%] items-end @xl:inset-x-auto @xl:bottom-16 @xl:right-3 @xl:top-26 @xl:items-start @4xl:top-15"
              }`}
            >
              <div className="pointer-events-auto flex max-h-full w-full">{panel}</div>
            </div>
          )}

          {/* jos-stânga: legendă și incidente fără zonă */}
          <div className="pointer-events-none absolute bottom-14 left-2 z-30 flex flex-col items-start gap-2 @md:left-3 @lg:bottom-3">
            <div className="pointer-events-auto">
              <UnlocatedIncidents incidents={unlocated} onSelect={selectIncident} />
            </div>
            {!(compact && panel) && (
              <div className="pointer-events-auto">
                <MapLegend theme={theme} movements={events !== undefined} crowd={layers.crowd} crowdLegend={heat?.legend} />
              </div>
            )}
          </div>

          {/* jos-dreapta: controale de cameră */}
          {!show2D && (
            <div className="pointer-events-auto absolute bottom-2 right-2 z-30 flex flex-col items-end gap-2 @md:bottom-3 @md:right-3">
              {!(compact && panel) && (
                <span
                  ref={scaleRef}
                  aria-hidden
                  className="pointer-events-none block border-x-2 border-b-2 border-ink bg-night py-0.5 text-center text-xs font-semibold leading-none text-ink"
                />
              )}
              <CameraControls
                mode={mode}
                onZoomIn={() => commandsRef.current?.zoomBy(1.8)}
                onZoomOut={() => commandsRef.current?.zoomBy(1 / 1.8)}
                onReset={() => {
                  clearSelection();
                  commandsRef.current?.reset();
                }}
                onToggleMode={() => setMode((current) => (current === "3d" ? "2d" : "3d"))}
                onFaceNorth={() => commandsRef.current?.faceNorth()}
                compassRef={compassRef}
                fullscreen={fullscreen}
                canFullscreen={canFullscreen && !compact}
                onToggleFullscreen={toggleFullscreen}
              />
            </div>
          )}

        </>
      )}
    </div>
  );
}

function MapLoading() {
  return (
    <div role="status" className="absolute inset-0 grid place-items-center">
      <div className="flex flex-col items-center gap-3 text-xs text-muted">
        <span className="size-7 animate-spin rounded-full border-2 border-line border-t-accent" aria-hidden />
        Se încarcă harta 3D…
      </div>
    </div>
  );
}

/** Dacă scena 3D aruncă o eroare (ex. contextul WebGL nu poate fi creat), trecem la planul 2D. */
class SceneBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error("Harta 3D nu a pornit, se afișează planul 2D.", error);
    this.props.onError();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

// ---- detectări din browser (fără setState în efecte) ----

const subscribeNothing = () => () => {};

let webglSupport: boolean | null = null;
function detectWebGL() {
  if (webglSupport === null) {
    try {
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("webgl2") ?? canvas.getContext("webgl");
      webglSupport = context !== null;
      // eliberăm imediat contextul de test: browserele permit doar câteva contexte WebGL deodată
      context?.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      webglSupport = false;
    }
  }
  return webglSupport;
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
function prefersReducedMotion() {
  return window.matchMedia(REDUCED_MOTION).matches;
}

function subscribeFullscreen(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}
