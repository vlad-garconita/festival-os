"use client";

import { Line } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { memo, useEffect, useMemo, useRef } from "react";
import type { Color, Group, Mesh, MeshBasicMaterial } from "three";
import { ZONES } from "@/lib/mock-data";
import type { Zone } from "@/lib/types";
import { incidentMarkerSize, markerHeight, toWorld, type MapPoint, type PlacedIncident, type PlacedTeam } from "../layout";
import { severityColor, type MapPalette } from "../palette";
import { DEPARTMENT_COLOR_KEY } from "../theme";

// Marcajele 3D. Etichetele lor sunt DOM obișnuit, în stratul de etichete din `festival-map.tsx`
// (poziționat de `LabelProjector`); aici doar raportăm selecția și hover-ul.

/** Un click care vine după o tragere a hărții nu e o selecție. */
const isDrag = (event: ThreeEvent<MouseEvent>) => event.delta > 6;

export type HoverTarget = { kind: "incident" | "team"; id: string } | null;

/**
 * Cursorul „mână” peste obiectele clicabile, ținut într-un ref, nu în stare React: hover-ul nu
 * re-randează componenta. Dacă obiectul dispare cât e sub cursor, cursorul se resetează.
 */
function useHoverCursor(onChange?: (hovered: boolean) => void) {
  const hovered = useRef(false);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });
  useEffect(
    () => () => {
      if (hovered.current) document.body.style.cursor = "";
    },
    [],
  );
  return useMemo(
    () => ({
      onPointerOver(event: ThreeEvent<PointerEvent>) {
        event.stopPropagation();
        hovered.current = true;
        document.body.style.cursor = "pointer";
        onChangeRef.current?.(true);
      },
      onPointerOut() {
        hovered.current = false;
        document.body.style.cursor = "";
        onChangeRef.current?.(false);
      },
    }),
    [],
  );
}

function useHover(kind: "incident" | "team", id: string, onHover: (target: HoverTarget) => void) {
  return useHoverCursor((hovered) => onHover(hovered ? { kind, id } : null));
}

// ---- Incidente -----------------------------------------------------------------------------

interface IncidentMarkerProps {
  item: PlacedIncident;
  palette: MapPalette;
  selected: boolean;
  animate: boolean;
  touch: boolean;
  onSelect: (id: string) => void;
  onHover: (target: HoverTarget) => void;
}

const IncidentMarker = memo(function IncidentMarker({ item, palette, selected, animate, touch, onSelect, onHover }: IncidentMarkerProps) {
  const { incident, zone, point } = item;
  const severity = incident.triage?.severity ?? null;
  const critical = severity === "critica";
  const color = severityColor(palette, severity);
  const height = markerHeight(zone);
  const [x, , z] = toWorld(point[0], point[1]);
  const hover = useHover("incident", incident.id, onHover);

  const head = useRef<Group>(null);
  const pulse = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (head.current) head.current.position.y = height + (animate ? Math.sin(t * 1.6 + point[0]) * 0.18 : 0);
    if (pulse.current) {
      const phase = animate ? (t * 0.7) % 1 : 0.5;
      pulse.current.scale.setScalar(1 + phase * 2.4);
      (pulse.current.material as MeshBasicMaterial).opacity = (1 - phase) * 0.55;
    }
  });

  const size = incidentMarkerSize(severity, selected);

  return (
    <group position={[x, 0, z]}>
      {/* tija spre sol și inelul de bază */}
      <mesh position={[0, height / 2, 0]}>
        <cylinderGeometry args={[0.045, 0.045, height, 5]} />
        <meshBasicMaterial color={color} transparent opacity={selected ? 0.9 : 0.45} toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.2, 0]}>
        <ringGeometry args={[0.75, 1.1, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.75} toneMapped={false} depthWrite={false} />
      </mesh>
      {critical && (
        <mesh ref={pulse} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.22, 0]}>
          <ringGeometry args={[0.9, 1.15, 40]} />
          <meshBasicMaterial color={color} transparent opacity={0.5} toneMapped={false} depthWrite={false} />
        </mesh>
      )}
      <group ref={head} position={[0, height, 0]}>
        <mesh>
          <octahedronGeometry args={[size, 0]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
        {(critical || selected) && (
          <mesh>
            <sphereGeometry args={[size * 1.75, 20, 14]} />
            <meshBasicMaterial color={color} transparent opacity={selected ? 0.22 : 0.14} toneMapped={false} depthWrite={false} />
          </mesh>
        )}
        {selected && (
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[size * 1.9, size * 2.15, 40]} />
            <meshBasicMaterial color={palette.ink} toneMapped={false} />
          </mesh>
        )}
        {/* țintă mai mare decât marcajul, pentru tap pe telefon */}
        <mesh
          onClick={(event) => {
            if (isDrag(event)) return;
            event.stopPropagation();
            onSelect(incident.id);
          }}
          {...hover}
        >
          <sphereGeometry args={[touch ? 2.4 : 1.6, 10, 8]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      </group>
    </group>
  );
});

export function IncidentMarkers(props: {
  items: PlacedIncident[];
  palette: MapPalette;
  selectedId: string | null;
  animate: boolean;
  touch: boolean;
  onSelect: (id: string) => void;
  onHover: (target: HoverTarget) => void;
}) {
  const { items, selectedId, ...rest } = props;
  return (
    <group>
      {items.map((item) => (
        <IncidentMarker key={item.incident.id} item={item} selected={item.incident.id === selectedId} {...rest} />
      ))}
    </group>
  );
}

// ---- Echipe (la postul alocat, nu poziții GPS) ---------------------------------------------

interface TeamMarkerProps {
  item: PlacedTeam;
  palette: MapPalette;
  selected: boolean;
  busy: boolean;
  touch: boolean;
  onSelect: (id: string) => void;
  onHover: (target: HoverTarget) => void;
}

const TeamMarker = memo(function TeamMarker({ item, palette, selected, busy, touch, onSelect, onHover }: TeamMarkerProps) {
  const { team, point } = item;
  const color = palette[DEPARTMENT_COLOR_KEY[team.departmentId]];
  const [x, , z] = toWorld(point[0], point[1]);
  const hover = useHover("team", team.id, onHover);
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.45, 0]}>
        <cylinderGeometry args={[0.55, 0.55, 0.9, 6]} />
        <meshStandardMaterial color={color} roughness={0.5} emissive={color} emissiveIntensity={0.25} flatShading />
      </mesh>
      <mesh position={[0, 0.95, 0]}>
        <cylinderGeometry args={[0.3, 0.3, 0.12, 6]} />
        <meshBasicMaterial color={busy ? palette.high : palette.done} toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
        <ringGeometry args={[0.75, selected ? 1.05 : 0.88, 6]} />
        <meshBasicMaterial color={selected ? palette.ink : color} transparent opacity={selected ? 1 : 0.6} toneMapped={false} />
      </mesh>
      <mesh
        position={[0, 0.6, 0]}
        onClick={(event) => {
          if (isDrag(event)) return;
          event.stopPropagation();
          onSelect(team.id);
        }}
        {...hover}
      >
        <cylinderGeometry args={[touch ? 1.6 : 1.1, touch ? 1.6 : 1.1, 1.6, 8]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
    </group>
  );
});

export function TeamMarkers(props: {
  items: PlacedTeam[];
  palette: MapPalette;
  selectedTeamId: string | null;
  busyTeamIds: ReadonlySet<string>;
  touch: boolean;
  onSelect: (id: string) => void;
  onHover: (target: HoverTarget) => void;
}) {
  const { items, selectedTeamId, busyTeamIds, ...rest } = props;
  return (
    <group>
      {items.map((item) => (
        <TeamMarker
          key={item.team.id}
          item={item}
          selected={item.team.id === selectedTeamId}
          busy={busyTeamIds.has(item.team.id)}
          {...rest}
        />
      ))}
    </group>
  );
}

// ---- Zone: suprafețe de selecție și evidențiere ----------------------------------------------

const ZoneHitArea = memo(function ZoneHitArea({ zone, onSelect }: { zone: Zone; onSelect: (id: string) => void }) {
  const hover = useHoverCursor();
  const [x, , z] = toWorld(zone.x, zone.y);
  return (
    <mesh
      position={[x, zone.height / 2, z]}
      onClick={(event) => {
        if (isDrag(event)) return;
        event.stopPropagation();
        onSelect(zone.id);
      }}
      {...hover}
    >
      <boxGeometry args={[zone.width, zone.height, zone.depth]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
    </mesh>
  );
});

export const ZoneHitAreas = memo(function ZoneHitAreas({ onSelect }: { onSelect: (id: string) => void }) {
  return (
    <group>
      {ZONES.map((zone) => (
        <ZoneHitArea key={zone.id} zone={zone} onSelect={onSelect} />
      ))}
    </group>
  );
});

/** Conturul unei zone la sol: selecția (accent puternic) sau postul echipei (accent). */
export function ZoneOutline({ zone, color, fill, animate }: { zone: Zone; color: Color; fill: number; animate: boolean }) {
  const [x, , z] = toWorld(zone.x, zone.y);
  const w = zone.width / 2 + 0.6;
  const d = zone.depth / 2 + 0.6;
  const fillRef = useRef<MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    if (fillRef.current && animate) fillRef.current.opacity = fill * (0.75 + Math.sin(clock.elapsedTime * 2.2) * 0.25);
  });
  const corners = useMemo(
    () =>
      [
        [-w, 0.25, -d],
        [w, 0.25, -d],
        [w, 0.25, d],
        [-w, 0.25, d],
        [-w, 0.25, -d],
      ] as [number, number, number][],
    [w, d],
  );
  return (
    <group position={[x, 0, z]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.2, 0]}>
        <planeGeometry args={[w * 2, d * 2]} />
        <meshBasicMaterial ref={fillRef} color={color} transparent opacity={fill} toneMapped={false} depthWrite={false} />
      </mesh>
      <Line points={corners} color={color} lineWidth={2.2} />
    </group>
  );
}

// ---- Traseu ---------------------------------------------------------------------------------

export function RouteLine({ points, color, animate }: { points: MapPoint[]; color: Color; animate: boolean }) {
  const world = useMemo(() => points.map(([px, py]) => toWorld(px, py, 0.45)), [points]);
  const ref = useRef<{ material: { dashOffset: number } } | null>(null);
  useFrame((_, delta) => {
    if (animate && ref.current) ref.current.material.dashOffset -= delta * 2.2;
  });
  const [start, end] = [world[0], world[world.length - 1]];
  return (
    <group>
      <Line points={world} color={color} lineWidth={7} transparent opacity={0.18} />
      <Line ref={ref as never} points={world} color={color} lineWidth={2.6} dashed dashSize={1.1} gapSize={0.7} />
      {[start, end].map((position, index) => (
        <mesh key={index} position={position} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[index ? 0.6 : 0.45, 24]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}
