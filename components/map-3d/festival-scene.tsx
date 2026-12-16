"use client";

import { Canvas } from "@react-three/fiber";
import { memo, useMemo, type Ref, type RefObject } from "react";
import type { Zone } from "@/lib/types";
import type { CrowdDensitySource } from "./crowd-density";
import type { MapPoint } from "./layout";
import type { TeamMovement } from "./movements";
import type { MapView } from "./groups";
import { buildPalette, decorPalette } from "./palette";
import { CameraRig, type CameraCommands, type ViewMode } from "./scene/camera-rig";
import { CrowdHeatmap } from "./scene/crowd-heatmap";
import { AudienceAreas, Fences, Roads, Terrain, Vegetation } from "./scene/environment";
import { LabelProjector, ViewReporter } from "./scene/label-projector";
import { MetricGrid, RouteLine, UserMarker, ZoneHitAreas, ZoneOutline } from "./scene/markers";
import { Structures } from "./scene/structures";
import { TeamMovements } from "./scene/teams";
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
  movements: TeamMovement[];
  /** echipele ale căror trasee ies în evidență; gol = toate la fel */
  highlightedTeamIds: ReadonlySet<string>;
  selectedZone: Zone | null;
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
  /** vederea s-a schimbat destul cât să se refacă bulele */
  onView: (view: MapView) => void;
  onSelectZone: (id: string) => void;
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
  const decor = useMemo(() => decorPalette(palette), [palette]);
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
      <Vegetation palette={decor} lowDetail={lowDetail} />
      <Structures palette={decor} lowDetail={lowDetail} />
      <ZoneHitAreas onSelect={props.onSelectZone} />

      {layers.crowd && props.crowdSource && <CrowdHeatmap source={props.crowdSource} resolution={lowDetail ? 100 : 160} />}

      {props.focusZone && (
        <ZoneOutline zone={props.focusZone} color={palette.accent} fill={0.12} animate={animate} />
      )}
      {props.selectedZone && props.selectedZone.id !== props.focusZone?.id && (
        <ZoneOutline zone={props.selectedZone} color={palette.accentStrong} fill={0.1} animate={false} />
      )}
      {props.route && <RouteLine points={props.route} color={palette.accentStrong} animate={animate} />}

      <MetricGrid color={palette.ink} />
      {props.userLocation && <UserMarker {...props.userLocation} color={palette.accent} ink={palette.ink} />}

      <ViewReporter onView={props.onView} />
      <LabelProjector layerRef={props.labelLayerRef} />
      {layers.teams && (
        <TeamMovements items={props.movements} highlightedIds={props.highlightedTeamIds} palette={palette} animate={animate} />
      )}
    </Canvas>
  );
});
