"use client";

import { Line } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { memo, useMemo, useRef } from "react";
import { Object3D, Shape, type Group, type InstancedMesh } from "three";
import { toWorld, type MapPoint } from "../layout";
import type { TeamMovement } from "../movements";
import type { MapPalette } from "../palette";

// Traseele echipelor spre incidente și inelul de la sosire. Insignele echipelor sunt DOM, în `map-labels.tsx`,
// ca să se poată da la o parte din calea bulelor.

const RING_PX = 30;
const ARROW_GAP = 5;
const ARROW_SPEED = 2.4;
/** Peste atâtea echipe pe drum, traseele care nu sunt alese și nu duc la un critic se subțiază, ca să rămână incidentele în față. */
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

/** Unde ajunge traseul. Echipa care vine e desenată deasupra incidentului, în stratul de etichete. */
function Arrival({ point, color, animate }: { point: MapPoint; color: string; animate: boolean }) {
  const root = useRef<Group>(null);
  const pulse = useRef<Object3D>(null);
  useFrame(({ camera, clock }) => {
    root.current?.scale.setScalar(RING_PX / camera.zoom);
    if (animate) pulse.current?.scale.setScalar(0.8 + ((clock.elapsedTime * 0.8) % 1) * 0.6);
  });
  return (
    <group ref={root} position={toWorld(point[0], point[1], 0.4)}>
      <mesh ref={pulse as never} rotation={[-Math.PI / 2, 0, 0]} renderOrder={3}>
        <ringGeometry args={[0.42, 0.56, 32]} />
        <meshBasicMaterial color={color} transparent toneMapped={false} depthTest={false} depthWrite={false} />
      </mesh>
    </group>
  );
}

/**
 * Toate echipele aflate pe drum. Roșu = spre un incident critic, restul neutre: departamentul se vede pe pictogramă.
 * Dacă `highlightedIds` nu e gol, celelalte trasee se estompează.
 */
export function TeamMovements({ items, highlightedIds, palette, animate }: {
  items: TeamMovement[];
  highlightedIds: ReadonlySet<string>;
  palette: MapPalette;
  animate: boolean;
}) {
  const night = `#${palette.night.getHexString()}`;
  const critical = `#${palette.critical.getHexString()}`;
  const neutral = `#${palette.ink.clone().lerp(palette.night, 0.5).getHexString()}`;
  return (
    <group>
      {items.map((item, index) => {
        const faded = highlightedIds.size > 0 && !highlightedIds.has(item.team.id);
        // 0, 1, -1, 2, -2…: traseele se așază de o parte și de alta a aleii
        const lane = index % 2 ? (index + 1) / 2 : -index / 2;
        const color = item.critical ? critical : neutral;
        const thin = items.length > MANY && !item.critical && !highlightedIds.has(item.team.id);
        return (
          <group key={item.team.id}>
            <MovementLine points={item.points} lane={lane} color={color} night={night} faded={faded} thin={thin} animate={animate} />
            {!faded && <Arrival point={item.points[item.points.length - 1]} color={color} animate={animate} />}
          </group>
        );
      })}
    </group>
  );
}
