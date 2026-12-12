"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { Euler, Matrix4, Quaternion, Vector3, type InstancedMesh } from "three";
import type { MapPoint } from "../layout";
import { toWorld } from "../layout";

export interface InstanceTransform {
  position: [number, number, number];
  scale?: [number, number, number];
  rotation?: [number, number, number];
}

/**
 * O singură plasă instanțiată pentru obiecte repetate (stâlpi, corturi, mese...).
 * Copiii sunt geometria și materialul. Numărul de instanțe face parte din `key`, ca plasa să se
 * recreeze dacă se schimbă (InstancedMesh are capacitate fixă).
 */
export function Instanced({
  items,
  children,
  castShadow = false,
  receiveShadow = false,
}: {
  items: readonly InstanceTransform[];
  children: ReactNode;
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  return (
    <InstancedInner key={items.length} items={items} castShadow={castShadow} receiveShadow={receiveShadow}>
      {children}
    </InstancedInner>
  );
}

function InstancedInner({
  items,
  children,
  castShadow,
  receiveShadow,
}: {
  items: readonly InstanceTransform[];
  children: ReactNode;
  castShadow: boolean;
  receiveShadow: boolean;
}) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const matrix = new Matrix4();
    const quaternion = new Quaternion();
    const euler = new Euler();
    const position = new Vector3();
    const scale = new Vector3();
    items.forEach((item, index) => {
      euler.set(...(item.rotation ?? [0, 0, 0]));
      quaternion.setFromEuler(euler);
      position.set(...item.position);
      scale.set(...(item.scale ?? [1, 1, 1]));
      mesh.setMatrixAt(index, matrix.compose(position, quaternion, scale));
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);

  if (items.length === 0) return null;
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, items.length]} castShadow={castShadow} receiveShadow={receiveShadow}>
      {children}
    </instancedMesh>
  );
}

/** O bară (cutie) întinsă între două puncte de pe hartă, ex. alei, garduri, șine. */
export function Segment({
  from,
  to,
  width,
  height,
  elevation = 0,
  color,
  opacity,
  receiveShadow = false,
}: {
  from: MapPoint;
  to: MapPoint;
  width: number;
  height: number;
  elevation?: number;
  color: string;
  opacity?: number;
  receiveShadow?: boolean;
}) {
  const [ax, , az] = toWorld(from[0], from[1]);
  const [bx, , bz] = toWorld(to[0], to[1]);
  const length = Math.hypot(bx - ax, bz - az);
  return (
    <mesh
      position={[(ax + bx) / 2, elevation + height / 2, (az + bz) / 2]}
      rotation={[0, -Math.atan2(bz - az, bx - ax), 0]}
      receiveShadow={receiveShadow}
    >
      <boxGeometry args={[length, height, width]} />
      <meshStandardMaterial
        color={color}
        roughness={0.9}
        transparent={opacity !== undefined}
        opacity={opacity ?? 1}
        depthWrite={opacity === undefined}
      />
    </mesh>
  );
}
