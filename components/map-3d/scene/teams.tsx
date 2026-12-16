"use client";

import { Line } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { memo, useEffect, useMemo, useRef } from "react";
import { CanvasTexture, Object3D, Shape, Sprite, SRGBColorSpace, type Group, type InstancedMesh, type Intersection, type Raycaster } from "three";
import type { DepartmentId } from "@/lib/types";
import { toWorld, type MapPoint, type PlacedTeam } from "../layout";
import { endpoint, type TeamMovement } from "../movements";
import type { MapPalette } from "../palette";
import { TEAM_GLYPH } from "../team-icons";
import { DEPARTMENT_COLOR_KEY } from "../theme";
import { isDrag, useHover, type HoverTarget } from "./markers";

// Echipele: insigna de la post, traseul spre incident și punctul de sosire.
// Insignele și punctele de sosire au mărime fixă în pixeli, ca să se vadă la orice zoom.

const BADGE_PX = 34;
const PIN_PX = 30;
const TEXTURE = 128;

const css = (palette: MapPalette, department: DepartmentId) => `#${palette[DEPARTMENT_COLOR_KEY[department]].getHexString()}`;

function draw(height: number, paint: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (context) paint(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function glyph(context: CanvasRenderingContext2D, department: DepartmentId, color: string, size: number) {
  context.save();
  context.translate(TEXTURE / 2 - size / 2, TEXTURE / 2 - size / 2);
  context.scale(size / 24, size / 24);
  context.fillStyle = color;
  context.fill(new Path2D(TEAM_GLYPH[department]), "evenodd");
  context.restore();
}

function disc(context: CanvasRenderingContext2D, x: number, y: number, radius: number, fill: string) {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = fill;
  context.fill();
}

/** Disc alb cu inel și pictogramă; punctul portocaliu = echipă ocupată. */
function badgeTexture(palette: MapPalette, department: DepartmentId, busy: boolean) {
  const color = css(palette, department);
  const middle = TEXTURE / 2;
  return draw(TEXTURE, (context) => {
    disc(context, middle, middle, 63, `#${palette.night.getHexString()}`);
    disc(context, middle, middle, 58, color);
    disc(context, middle, middle, 48, "#ffffff");
    glyph(context, department, color, 70);
    if (busy) {
      disc(context, 106, 22, 21, `#${palette.night.getHexString()}`);
      disc(context, 106, 22, 16, `#${palette.high.getHexString()}`);
    }
  });
}

/** Pin plin, cu vârful în locul unde trebuie să ajungă echipa. */
function pinTexture(palette: MapPalette, department: DepartmentId) {
  return draw(160, (context) => {
    const middle = TEXTURE / 2;
    const shape = (grow: number, fill: string) => {
      context.beginPath();
      context.arc(middle, middle, 50 + grow, Math.PI * 0.82, Math.PI * 0.18);
      context.lineTo(middle, 146 + grow * 1.4);
      context.closePath();
      context.fillStyle = fill;
      context.fill();
    };
    shape(8, "#ffffff");
    shape(0, css(palette, department));
    glyph(context, department, "#ffffff", 62);
  });
}

function useTexture(create: () => CanvasTexture) {
  const texture = useMemo(() => create(), [create]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

/** Insignele se desenează peste clădiri, deci primesc și click-ul înaintea zonei din fața lor. */
function raycastOnTop(this: Sprite, raycaster: Raycaster, hits: Intersection[]) {
  const before = hits.length;
  Sprite.prototype.raycast.call(this, raycaster, hits);
  for (const hit of hits.slice(before)) hit.distance = 0.1;
}

// ---- Insigna de la post (postul alocat, nu poziție GPS) --------------------------------------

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
  const { team, point, slot } = item;
  const { departmentId } = team;
  const hover = useHover("team", team.id, onHover);
  const texture = useTexture(useMemo(() => () => badgeTexture(palette, departmentId, busy), [palette, departmentId, busy]));
  const sprite = useRef<Sprite>(null);
  const size = (touch ? BADGE_PX + 4 : BADGE_PX) * (selected ? 1.3 : 1);
  useFrame(({ camera }) => sprite.current?.scale.setScalar(size / camera.zoom));
  return (
    <sprite
      ref={sprite}
      position={toWorld(point[0], point[1], 0.3)}
      center-x={0.5 - slot * 1.05}
      center-y={0}
      renderOrder={selected ? 5 : 4}
      raycast={raycastOnTop}
      onClick={(event: ThreeEvent<MouseEvent>) => {
        if (isDrag(event)) return;
        event.stopPropagation();
        onSelect(team.id);
      }}
      {...hover}
    >
      <spriteMaterial map={texture} depthTest={false} depthWrite={false} toneMapped={false} />
    </sprite>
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

// ---- Traseul spre incident -------------------------------------------------------------------

const ARROW_GAP = 5;
const ARROW_SPEED = 2.4;
/** Peste atâtea echipe pe drum, traseele care nu sunt alese se subțiază, ca să rămână incidentele în față. */
const MANY = 5;
/** Trasee diferite pe aceeași alee merg în paralel, nu unul peste altul. */
const LANE = 0.7;

function arrowShape() {
  const shape = new Shape();
  shape.moveTo(0.6, 0);
  shape.lineTo(-0.5, 0.55);
  shape.lineTo(-0.2, 0);
  shape.lineTo(-0.5, -0.55);
  shape.closePath();
  return shape;
}

/** Săgeți care înaintează spre incident; fără animații rămân pe loc, dar arată tot direcția. */
function Arrows({ points, opacity, animate }: { points: [number, number, number][]; opacity: number; animate: boolean }) {
  const mesh = useRef<InstancedMesh>(null);
  const shape = useMemo(() => arrowShape(), []);
  const { legs, total } = useMemo(() => {
    const list: { from: [number, number, number]; start: number; dx: number; dz: number }[] = [];
    let walked = 0;
    for (let index = 1; index < points.length; index += 1) {
      const [from, to] = [points[index - 1], points[index]];
      const length = Math.hypot(to[0] - from[0], to[2] - from[2]);
      if (length < 1e-3) continue;
      list.push({ from, start: walked, dx: (to[0] - from[0]) / length, dz: (to[2] - from[2]) / length });
      walked += length;
    }
    return { legs: list, total: walked };
  }, [points]);
  const count = Math.max(1, Math.floor(total / ARROW_GAP));
  const dummy = useMemo(() => new Object3D(), []);

  useFrame(({ clock, camera }) => {
    if (!mesh.current || legs.length === 0) return;
    const shift = animate ? (clock.elapsedTime * ARROW_SPEED) % (total / count) : total / count / 2;
    const size = Math.min(1.5, 13 / camera.zoom);
    for (let index = 0; index < count; index += 1) {
      const at = (index * total) / count + shift;
      const leg = legs.findLast((item) => item.start <= at) ?? legs[0];
      dummy.position.set(leg.from[0] + leg.dx * (at - leg.start), leg.from[1] + 0.05, leg.from[2] + leg.dz * (at - leg.start));
      // culcată pe sol, cu vârful în sensul de mers
      dummy.rotation.set(-Math.PI / 2, 0, -Math.atan2(leg.dz, leg.dx));
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      mesh.current.setMatrixAt(index, dummy.matrix);
    }
    mesh.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh key={count} ref={mesh} args={[undefined, undefined, count]} frustumCulled={false} renderOrder={3}>
      <shapeGeometry args={[shape]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={opacity} toneMapped={false} depthTest={false} depthWrite={false} />
    </instancedMesh>
  );
}

const MovementLine = memo(function MovementLine({ points, lane, color, night, faded, thin, animate }: {
  points: MapPoint[];
  lane: number;
  color: string;
  night: string;
  faded: boolean;
  thin: boolean;
  animate: boolean;
}) {
  const world = useMemo(
    () =>
      points.map(([x, y], index) => {
        const shift = index === 0 || index === points.length - 1 ? 0 : lane * LANE;
        return toWorld(x + shift, y + shift, 0.5);
      }),
    [points, lane],
  );
  const opacity = faded ? 0.3 : 1;
  return (
    <group>
      <Line points={world} color={night} lineWidth={thin ? 4.5 : 9} transparent opacity={opacity * 0.7} depthTest={false} renderOrder={1} />
      <Line points={world} color={color} lineWidth={thin ? 2.5 : 5.5} transparent opacity={opacity} depthTest={false} renderOrder={2} />
      {!faded && <Arrows points={world} opacity={thin ? 0.7 : 0.95} animate={animate} />}
    </group>
  );
});

function Waypoint({ point, slot, department, palette, faded, animate }: {
  point: MapPoint;
  slot: number;
  department: DepartmentId;
  palette: MapPalette;
  faded: boolean;
  animate: boolean;
}) {
  const root = useRef<Group>(null);
  const pulse = useRef<Object3D>(null);
  const texture = useTexture(useMemo(() => () => pinTexture(palette, department), [palette, department]));
  useFrame(({ camera, clock }) => {
    root.current?.scale.setScalar(PIN_PX / camera.zoom);
    if (animate) pulse.current?.scale.setScalar(0.8 + ((clock.elapsedTime * 0.8) % 1) * 0.6);
  });
  return (
    <group ref={root} position={toWorld(point[0], point[1], 0.4)}>
      {!faded && (
        <mesh ref={pulse as never} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
          <ringGeometry args={[0.42, 0.56, 32]} />
          <meshBasicMaterial color={palette[DEPARTMENT_COLOR_KEY[department]]} transparent toneMapped={false} depthTest={false} depthWrite={false} />
        </mesh>
      )}
      <sprite center-x={0.5 - slot} center-y={0.04} scale={[1, 1.25, 1]} renderOrder={4}>
        <spriteMaterial map={texture} opacity={faded ? 0.45 : 1} depthTest={false} depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

/** Toate echipele aflate pe drum. Dacă `highlightedIds` nu e gol, celelalte trasee se estompează. */
export function TeamMovements({ items, highlightedIds, palette, animate }: {
  items: TeamMovement[];
  highlightedIds: ReadonlySet<string>;
  palette: MapPalette;
  animate: boolean;
}) {
  const night = `#${palette.night.getHexString()}`;
  return (
    <group>
      {items.map(({ team, points }, index) => {
        const together = items.filter((item) => endpoint(item) === endpoint({ points }));
        const faded = highlightedIds.size > 0 && !highlightedIds.has(team.id);
        // 0, 1, -1, 2, -2…: traseele se așază de o parte și de alta a aleii
        const lane = index % 2 ? (index + 1) / 2 : -index / 2;
        return (
          <group key={team.id}>
            <MovementLine points={points} lane={lane} color={css(palette, team.departmentId)} night={night} faded={faded} thin={items.length > MANY && !highlightedIds.has(team.id)} animate={animate} />
            <Waypoint
              point={points[points.length - 1]}
              slot={together.findIndex((item) => item.team.id === team.id) - (together.length - 1) / 2}
              department={team.departmentId}
              palette={palette}
              faded={faded}
              animate={animate}
            />
          </group>
        );
      })}
    </group>
  );
}
