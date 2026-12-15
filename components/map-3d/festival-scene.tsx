"use client";

import { Canvas } from "@react-three/fiber";
import { memo, useMemo, type Ref, type RefObject } from "react";
import type { Zone } from "@/lib/types";
import type { CrowdDensitySource } from "./crowd-density";
import type { MapPoint, PlacedIncident, PlacedTeam } from "./layout";
import type { TeamMovement } from "./movements";
import { buildPalette } from "./palette";
import { CameraRig, type CameraCommands, type ViewMode } from "./scene/camera-rig";
import { CrowdHeatmap } from "./scene/crowd-heatmap";
import { AudienceAreas, Fences, Roads, Terrain, Vegetation } from "./scene/environment";
import { LabelProjector } from "./scene/label-projector";
import { IncidentMarkers, MetricGrid, RouteLine, UserMarker, ZoneHitAreas, ZoneOutline, type HoverTarget } from "./scene/markers";
import { Structures } from "./scene/structures";
import { TeamMarkers, TeamMovements } from "./scene/teams";
import type { MapTheme } from "./theme";

/** Unde e telefonul, din GPS. */
export interface UserLocation {
  point: MapPoint;
  /** marja de eroare, în metri */
  accuracy: number;
}

export interface MapLayers {
  incidents: boolean;
  teams: boolean;
  labels: boolean;
  crowd: boolean;
}

export interface FestivalSceneProps {
  theme: MapTheme;
  lowDetail: boolean;
  touch: boolean;
  animate: boolean;
  mode: ViewMode;
  layers: MapLayers;
  incidents: PlacedIncident[];
  teams: PlacedTeam[];
  busyTeamIds: ReadonlySet<string>;
  movements: TeamMovement[];
  /** echipele ale căror trasee ies în evidență; gol = toate la fel */
  highlightedTeamIds: ReadonlySet<string>;
  selectedIncidentId: string | null;
  selectedZone: Zone | null;
  selectedTeamId: string | null;
  focusZone: Zone | null;
  initialFocus: readonly [number, number] | null;
  route: MapPoint[] | null;
  ownRoute: MapPoint[] | null;
  userLocation: UserLocation | null;
  crowdSource: CrowdDensitySource | null;
  commandsRef: Ref<CameraCommands>;
  compassRef: RefObject<HTMLElement | null>;
  scaleRef: RefObject<HTMLElement | null>;
  /** stratul DOM cu etichete, poziționat pe cadru de `LabelProjector` */
  labelLayerRef: RefObject<HTMLDivElement | null>;
  onHover: (target: HoverTarget) => void;
  onSelectIncident: (id: string) => void;
  onSelectZone: (id: string) => void;
  onSelectTeam: (id: string) => void;
  onClearSelection: () => void;
}

/**
 * Scena 3D. Se încarcă doar în browser (next/dynamic, ssr: false) din `festival-map.tsx`.
 * `memo`: hover-ul pe un marcaj schimbă starea hărții (pentru etichete), dar nu și props-urile
 * scenei, așa că nu re-randează tot arborele 3D (teren, construcții, vegetație).
 */
export const FestivalScene = memo(function FestivalScene(props: FestivalSceneProps) {
  const { theme, lowDetail, touch, animate, layers } = props;
  const palette = useMemo(() => buildPalette(theme), [theme]);
  const keyLight = useMemo(() => `#${palette.ink.clone().lerp(palette.accentStrong, 0.25).getHexString()}`, [palette]);

  return (
    <Canvas
      orthographic
      camera={{ position: [60, 90, 110], zoom: 6, near: 0.1, far: 1000 }}
      dpr={[1, 1.5]}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      onPointerMissed={props.onClearSelection}
      aria-hidden
    >
      <hemisphereLight args={[keyLight, palette.night, 1.05]} />
      <ambientLight intensity={0.25} />
      <directionalLight position={[-45, 80, 25]} intensity={1.9} color={keyLight} />

      <CameraRig
        commandsRef={props.commandsRef}
        compassRef={props.compassRef}
        scaleRef={props.scaleRef}
        mode={props.mode}
        initialFocus={props.initialFocus}
        ownRoute={props.ownRoute}
        touch={touch}
        animate={animate}
      />

      <Terrain palette={palette} lowDetail={lowDetail} animate={animate} />
      <AudienceAreas palette={palette} />
      <Roads palette={palette} />
      <Fences palette={palette} lowDetail={lowDetail} />
      <Vegetation palette={palette} lowDetail={lowDetail} />
      <Structures palette={palette} lowDetail={lowDetail} />
      <ZoneHitAreas onSelect={props.onSelectZone} />

      {layers.crowd && props.crowdSource && <CrowdHeatmap source={props.crowdSource} palette={palette} resolution={lowDetail ? 100 : 160} />}

      {props.focusZone && (
        <ZoneOutline zone={props.focusZone} color={palette.accent} fill={0.12} animate={animate} />
      )}
      {props.selectedZone && props.selectedZone.id !== props.focusZone?.id && (
        <ZoneOutline zone={props.selectedZone} color={palette.accentStrong} fill={0.1} animate={false} />
      )}
      {props.route && <RouteLine points={props.route} color={palette.accentStrong} animate={animate} />}

      <MetricGrid color={palette.ink} />
      {props.userLocation && <UserMarker {...props.userLocation} color={palette.accent} ink={palette.ink} />}

      <LabelProjector layerRef={props.labelLayerRef} />
      {layers.teams && (
        <TeamMovements items={props.movements} highlightedIds={props.highlightedTeamIds} palette={palette} animate={animate} />
      )}
      {layers.teams && (
        <TeamMarkers
          items={props.teams}
          palette={palette}
          selectedTeamId={props.selectedTeamId}
          busyTeamIds={props.busyTeamIds}
          touch={touch}
          onSelect={props.onSelectTeam}
          onHover={props.onHover}
        />
      )}
      {layers.incidents && (
        <IncidentMarkers
          items={props.incidents}
          palette={palette}
          selectedId={props.selectedIncidentId}
          animate={animate}
          touch={touch}
          onSelect={props.onSelectIncident}
          onHover={props.onHover}
        />
      )}
    </Canvas>
  );
});
