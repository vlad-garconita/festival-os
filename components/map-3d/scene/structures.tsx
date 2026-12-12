"use client";

import { Line } from "@react-three/drei";
import { memo, useMemo, type ReactNode } from "react";
import { Color, DoubleSide } from "three";
import { ZONES } from "@/lib/mock-data";
import type { Zone } from "@/lib/types";
import { toWorld } from "../layout";
import type { MapPalette } from "../palette";
import { Instanced, type InstanceTransform } from "./primitives";

// =====================================================================================
// Arhitectura festivalului (fictivă). Fiecare zonă din ZONES primește o construcție
// potrivită id-ului ei, în limitele amprentei (width × depth) și ale înălțimii zonei.
// O zonă nouă, fără model dedicat, primește un pavilion generic după `kind`.
// Coordonatele locale: x spre est, z spre sud (spre public / spre ieșire), y în sus.
// =====================================================================================

type Vec3 = [number, number, number];
type Paint = string | Color;

interface StructureProps {
  zone: Zone;
  palette: MapPalette;
  lowDetail: boolean;
}

function Box({ p, s, c, glow = false, cast = true, opacity }: { p: Vec3; s: Vec3; c: Paint; glow?: boolean; cast?: boolean; opacity?: number }) {
  return (
    <mesh position={p} castShadow={cast && !glow} receiveShadow={!glow}>
      <boxGeometry args={s} />
      {glow ? (
        <meshBasicMaterial color={c} toneMapped={false} transparent={opacity !== undefined} opacity={opacity ?? 1} />
      ) : (
        <meshStandardMaterial color={c} roughness={0.78} metalness={0.06} transparent={opacity !== undefined} opacity={opacity ?? 1} />
      )}
    </mesh>
  );
}

/** Cort cu acoperiș în două ape (prismă triunghiulară), coama pe axa x. */
function Gable({ p, w, d, h, wall, roof }: { p: Vec3; w: number; d: number; h: number; wall: Paint; roof: Paint }) {
  const r = d / 1.6;
  return (
    <group position={p}>
      <Box p={[0, h / 2, 0]} s={[w, h, d]} c={wall} />
      <mesh position={[0, h + r * 0.5, 0]} rotation={[0, 0, Math.PI / 2]} castShadow receiveShadow>
        <cylinderGeometry args={[r, r, w + 0.3, 3, 1, false, Math.PI / 2]} />
        <meshStandardMaterial color={roof} roughness={0.85} flatShading />
      </mesh>
    </group>
  );
}

function Pole({ p, h, r = 0.08, c }: { p: [number, number]; h: number; r?: number; c: Paint }) {
  return (
    <mesh position={[p[0], h / 2, p[1]]} castShadow>
      <cylinderGeometry args={[r, r * 1.2, h, 6]} />
      <meshStandardMaterial color={c} roughness={0.5} metalness={0.35} />
    </mesh>
  );
}

function Ground({ w, d, c, opacity = 0.9 }: { w: number; d: number; c: Paint; opacity?: number }) {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]} receiveShadow>
      <planeGeometry args={[w, d]} />
      <meshStandardMaterial color={c} roughness={1} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

const tint = (palette: MapPalette, key: "gold" | "medium" | "done" | "high" | "violet" | "cyan", amount = 0.45) =>
  palette.raised.clone().lerp(palette[key], amount);

// ---- Scene ---------------------------------------------------------------------------

function MainStage({ palette, lowDetail }: StructureProps) {
  const fixtures = useMemo<InstanceTransform[]>(
    () => Array.from({ length: 11 }, (_, index) => ({ position: [-8 + index * 1.6, 10.75, 3.4] })),
    [],
  );
  return (
    <group>
      {/* scena propriu-zisă și aripile laterale */}
      <Box p={[0, 0.9, -0.8]} s={[18, 1.8, 7.4]} c={palette.structure} />
      <Box p={[0, 1.78, 2.92]} s={[18, 0.08, 0.1]} c={palette.gold} glow />
      <Box p={[-11, 2.6, -1]} s={[4, 5.2, 6]} c={palette.structure} />
      <Box p={[11, 2.6, -1]} s={[4, 5.2, 6]} c={palette.structure} />
      <Box p={[-11, 5.24, -1]} s={[4.05, 0.1, 6.05]} c={palette.gold} glow />
      <Box p={[11, 5.24, -1]} s={[4.05, 0.1, 6.05]} c={palette.gold} glow />
      <Box p={[-9.7, 0.45, 2.4]} s={[1.3, 0.9, 1.4]} c={palette.structureLight} />
      {/* peretele din spate și ecranul LED cu un soare stilizat */}
      <Box p={[0, 6, -4.45]} s={[20, 10.2, 0.6]} c={palette.structure} />
      <Box p={[0, 6.2, -4.1]} s={[13, 5.8, 0.12]} c={palette.screen} glow />
      <mesh position={[0, 6.4, -4.02]}>
        <circleGeometry args={[1.9, 40]} />
        <meshBasicMaterial color={palette.goldBright} toneMapped={false} />
      </mesh>
      {[5.05, 5.7, 6.35].map((y, index) => (
        <Box key={y} p={[0, y, -3.98]} s={[13, 0.14 + index * 0.02, 0.04]} c={palette.screen} glow cast={false} />
      ))}
      {/* structura acoperișului */}
      {[-9.4, 9.4].flatMap((x) =>
        [-4, 3.5].map((z) => <Box key={`${x}-${z}`} p={[x, 5.8, z]} s={[0.45, 11.6, 0.45]} c={palette.metal} />),
      )}
      <Box p={[0, 11.65, -0.25]} s={[20.2, 0.7, 8.8]} c={palette.roof} />
      <Box p={[0, 11.65, 4.2]} s={[20.2, 0.2, 0.1]} c={palette.gold} glow />
      {[-2, 0.8, 3.4].map((z) => (
        <Box key={z} p={[0, 11.15, z]} s={[19.4, 0.26, 0.26]} c={palette.metal} cast={false} />
      ))}
      <Instanced items={fixtures}>
        <boxGeometry args={[0.38, 0.38, 0.38]} />
        <meshBasicMaterial color={palette.goldBright} toneMapped={false} />
      </Instanced>
      {/* line array-uri și ecrane laterale */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <Box p={[side * 8.3, 8.1, 3.3]} s={[0.9, 3.6, 0.9]} c={palette.night} />
          <Box p={[side * 11.7, 7.5, 1.75]} s={[3.9, 2.7, 0.12]} c={palette.metal} />
          <Box p={[side * 11.7, 7.5, 1.83]} s={[3.6, 2.4, 0.06]} c={palette.screen} glow cast={false} />
        </group>
      ))}
      {/* bariera din fața scenei */}
      <Box p={[0, 0.45, 4.3]} s={[20, 0.9, 0.14]} c={palette.metal} />
      {/* turnul FOH și turnurile delay, în mijlocul publicului */}
      <Box p={[0, 1.2, 12]} s={[3, 2.4, 2.4]} c={palette.structure} />
      <Box p={[0, 2.5, 12]} s={[3.5, 0.22, 2.9]} c={palette.roof} />
      <Box p={[0, 1.6, 10.78]} s={[2.6, 0.35, 0.05]} c={palette.cyan} glow cast={false} />
      {!lowDetail &&
        [-8, 8].map((x) => (
          <group key={x}>
            <Box p={[x, 3.2, 13]} s={[0.35, 6.4, 0.35]} c={palette.metal} />
            <Box p={[x, 6.1, 13]} s={[0.9, 1.6, 0.9]} c={palette.night} />
          </group>
        ))}
    </group>
  );
}

/** Scena Sunset: o cochilie (semi-cupolă) cu fața spre plaja deschisă, spre est. */
function SunsetStage({ palette }: StructureProps) {
  return (
    <group rotation={[0, Math.PI / 2, 0]}>
      <Box p={[0, 0.6, -1.6]} s={[9, 1.2, 7]} c={palette.boardwalk} />
      <Box p={[0, 1.18, 1.92]} s={[9, 0.06, 0.08]} c={palette.gold} glow />
      <group position={[0, 1.2, -2.4]} scale={[1, 1.25, 1]}>
        <mesh castShadow receiveShadow>
          <sphereGeometry args={[4.8, 36, 12, Math.PI, Math.PI, 0, Math.PI / 2]} />
          <meshStandardMaterial color={palette.canvas} roughness={0.7} side={DoubleSide} />
        </mesh>
        <mesh>
          <torusGeometry args={[4.8, 0.1, 6, 48, Math.PI]} />
          <meshBasicMaterial color={palette.gold} toneMapped={false} />
        </mesh>
        <mesh position={[0, 0, -0.3]}>
          <torusGeometry args={[3.7, 0.06, 6, 40, Math.PI]} />
          <meshBasicMaterial color={palette.goldBright} toneMapped={false} />
        </mesh>
      </group>
      {[-1, 1].map((side) => (
        <Box key={side} p={[side * 4.3, 2.4, 1]} s={[0.8, 2.4, 0.8]} c={palette.night} />
      ))}
    </group>
  );
}

/** Scena Arena: cort-arenă hexagonal acoperit, cu bandă LED și catarg. */
function ArenaStage({ palette, zone }: StructureProps) {
  const stretch = Math.min(1.4, zone.width / zone.depth);
  return (
    <group>
      <group scale={[stretch, 1, 1]}>
        <mesh position={[0, 1.4, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[4.5, 4.5, 2.8, 6]} />
          <meshStandardMaterial color={palette.structure} roughness={0.8} flatShading />
        </mesh>
        <mesh position={[0, 2.35, 0]}>
          <cylinderGeometry args={[4.56, 4.56, 0.4, 6, 1, true]} />
          <meshBasicMaterial color={palette.cyan} toneMapped={false} />
        </mesh>
        <mesh position={[0, 2.8 + 2.1, 0]} castShadow>
          <coneGeometry args={[5.1, 4.2, 6]} />
          <meshStandardMaterial color={palette.roof} roughness={0.8} flatShading />
        </mesh>
        <mesh position={[0, 2.9, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[4.95, 0.07, 4, 6]} />
          <meshStandardMaterial color={palette.metal} metalness={0.4} roughness={0.5} />
        </mesh>
      </group>
      <Pole p={[0, 0]} h={8} r={0.09} c={palette.metal} />
      <mesh position={[0, 8.05, 0]}>
        <sphereGeometry args={[0.16, 10, 8]} />
        <meshBasicMaterial color={palette.critical} toneMapped={false} />
      </mesh>
      <Box p={[0, 1.3, 4.55]} s={[3, 2.6, 1.2]} c={palette.structureLight} />
      <Box p={[0, 2.62, 5.16]} s={[3, 0.1, 0.05]} c={palette.cyan} glow cast={false} />
    </group>
  );
}

// ---- Infrastructură ----------------------------------------------------------------------

function Backstage({ palette, zone, lowDetail }: StructureProps) {
  return (
    <group>
      <Ground w={zone.width + 1.2} d={zone.depth + 1.6} c={palette.restricted} />
      {/* containere de echipamente, unul suprapus */}
      {[-5.2, -1.6].map((x, index) => (
        <group key={x}>
          <Box p={[x, 0.65, -2.2]} s={[3.2, 1.3, 1.25]} c={index ? palette.metal : palette.structure} />
          <Box p={[x, 0.65, -0.7]} s={[3.2, 1.3, 1.25]} c={index ? palette.structure : palette.metal} />
        </group>
      ))}
      <Box p={[-5.2, 1.95, -2.2]} s={[3.2, 1.3, 1.25]} c={palette.structureLight} />
      {/* biroul de producție */}
      <Box p={[3.9, 1.2, -1.8]} s={[4, 2.4, 2.4]} c={palette.structureLight} />
      <Box p={[3.9, 2.45, -1.8]} s={[4.3, 0.14, 2.7]} c={palette.roof} />
      <Box p={[3.9, 1.5, -0.58]} s={[3.4, 0.4, 0.05]} c={palette.cyan} glow cast={false} />
      {/* camion de turneu */}
      <group position={[-2.6, 0, 2]}>
        <Box p={[-1.4, 0.85, 0]} s={[4.2, 1.7, 1.4]} c={palette.canvas} />
        <Box p={[1.5, 0.65, 0]} s={[1.3, 1.3, 1.35]} c={palette.structure} />
      </group>
      {/* generator */}
      <Box p={[5.4, 0.7, 1.9]} s={[1.8, 1.4, 1.1]} c={palette.metal} />
      <Pole p={[6.1, 1.9]} h={2.2} r={0.07} c={palette.night} />
      {!lowDetail && <Gable p={[1.8, 0, 2]} w={2.4} d={1.6} h={1} wall={palette.canvas} roof={palette.roof} />}
    </group>
  );
}

function FirstAidSign({ p, h, palette }: { p: [number, number]; h: number; palette: MapPalette }) {
  return (
    <group>
      <Pole p={p} h={h} r={0.06} c={palette.metal} />
      <Box p={[p[0], h + 0.6, p[1]]} s={[1.3, 1.3, 0.12]} c={palette.done} glow />
      <Box p={[p[0], h + 0.6, p[1] + 0.07]} s={[0.85, 0.26, 0.04]} c={palette.ink} glow cast={false} />
      <Box p={[p[0], h + 0.6, p[1] + 0.07]} s={[0.26, 0.85, 0.04]} c={palette.ink} glow cast={false} />
    </group>
  );
}

function MedicalCentral({ palette, zone }: StructureProps) {
  const tentWidth = zone.width * 0.62;
  return (
    <group>
      <Ground w={zone.width} d={zone.depth} c={palette.plaza} opacity={0.6} />
      <Gable p={[-1.6, 0, -0.9]} w={tentWidth} d={zone.depth * 0.55} h={1.6} wall={palette.canvas} roof={palette.ink} />
      <Box p={[-1.6, 1.3, -0.9 + zone.depth * 0.275 + 0.02]} s={[tentWidth * 0.8, 0.12, 0.04]} c={palette.done} glow cast={false} />
      {/* ambulanța */}
      <group position={[4.3, 0, 1.4]}>
        <Box p={[-0.4, 0.75, 0]} s={[2.6, 1.3, 1.2]} c={palette.canvas} />
        <Box p={[1.35, 0.6, 0]} s={[0.9, 1, 1.15]} c={palette.canvas} />
        <Box p={[-0.4, 0.55, 0.61]} s={[2.6, 0.18, 0.02]} c={palette.done} glow cast={false} />
        <Box p={[0.7, 1.47, 0]} s={[0.5, 0.12, 0.35]} c={palette.critical} glow />
      </group>
      {/* paturi de triaj */}
      {[-4, -2.3, -0.6].map((x) => (
        <Box key={x} p={[x, 0.3, 2.4]} s={[1.3, 0.3, 0.6]} c={palette.structureLight} />
      ))}
      <FirstAidSign p={[4.8, -1.8]} h={2.6} palette={palette} />
    </group>
  );
}

function MedicalBeach({ palette, zone }: StructureProps) {
  return (
    <group>
      <Gable p={[-1.6, 0, 0]} w={zone.width * 0.45} d={zone.depth * 0.6} h={1.4} wall={palette.canvas} roof={palette.ink} />
      {/* turn de salvamar */}
      <group position={[2.6, 0, -0.6]}>
        {[-0.6, 0.6].flatMap((x) => [-0.6, 0.6].map((z) => <Pole key={`${x}${z}`} p={[x, z]} h={2.2} r={0.07} c={palette.trunk} />))}
        <Box p={[0, 2.7, 0]} s={[1.7, 1.1, 1.7]} c={palette.canvas} />
        <Box p={[0, 3.32, 0]} s={[2, 0.14, 2]} c={palette.critical} />
      </group>
      <FirstAidSign p={[0.6, 2]} h={1.8} palette={palette} />
    </group>
  );
}

function BeachBar({ palette, lowDetail }: StructureProps) {
  const umbrellas = useMemo(
    () =>
      [
        [-4.8, -1.6],
        [-4.6, 1.6],
        [4.7, -1.5],
        [4.6, 1.7],
        [-2.6, 2.4],
        [2.6, 2.4],
      ].slice(0, lowDetail ? 4 : 6),
    [lowDetail],
  );
  const poles = useMemo<InstanceTransform[]>(() => umbrellas.map(([x, z]) => ({ position: [x, 1.05, z] })), [umbrellas]);
  const tops = useMemo<InstanceTransform[]>(() => umbrellas.map(([x, z]) => ({ position: [x, 2.15, z] })), [umbrellas]);
  return (
    <group>
      <Box p={[0, 0.08, 0]} s={[8, 0.16, 5]} c={palette.boardwalk} />
      <Box p={[0, 0.62, -0.9]} s={[5.6, 1.1, 0.9]} c={palette.trunk} />
      <Box p={[-2.45, 0.62, 0.55]} s={[0.8, 1.1, 2]} c={palette.trunk} />
      <Box p={[2.45, 0.62, 0.55]} s={[0.8, 1.1, 2]} c={palette.trunk} />
      <Box p={[0, 1.2, -0.42]} s={[5.6, 0.06, 0.06]} c={palette.gold} glow cast={false} />
      {[-2.6, 2.6].flatMap((x) => [-1.6, 1.4].map((z) => <Pole key={`${x}${z}`} p={[x, z]} h={2.7} r={0.08} c={palette.trunk} />))}
      <mesh position={[0, 3.3, -0.1]} rotation={[0, Math.PI / 4, 0]} scale={[1.35, 1, 0.85]} castShadow>
        <coneGeometry args={[4.2, 1.4, 4]} />
        <meshStandardMaterial color={palette.sandDune} roughness={1} flatShading />
      </mesh>
      <Instanced items={poles}>
        <cylinderGeometry args={[0.04, 0.04, 2.1, 5]} />
        <meshStandardMaterial color={palette.metal} />
      </Instanced>
      <Instanced items={tops} castShadow>
        <coneGeometry args={[1, 0.45, 8]} />
        <meshStandardMaterial color={palette.canvas} roughness={0.8} flatShading />
      </Instanced>
    </group>
  );
}

function FoodCourt({ palette, zone, lowDetail }: StructureProps) {
  const accents = useMemo(
    () => (["gold", "medium", "done", "high", "violet", "cyan"] as const).map((key) => tint(palette, key, 0.55)),
    [palette],
  );
  const stalls = useMemo(() => {
    const list: { x: number; z: number; rotation: number }[] = [];
    for (let index = 0; index < 6; index += 1) list.push({ x: -7 + index * 2.8, z: -3.3, rotation: 0 });
    list.push({ x: -8.1, z: 0.6, rotation: Math.PI / 2 }, { x: 8.1, z: 0.6, rotation: -Math.PI / 2 });
    return list;
  }, []);
  const tables = useMemo<InstanceTransform[]>(() => {
    const list: InstanceTransform[] = [];
    for (let row = 0; row < (lowDetail ? 2 : 3); row += 1) {
      for (let column = 0; column < 5; column += 1) list.push({ position: [-4.8 + column * 2.4, 0.42, 0 + row * 1.5] });
    }
    return list;
  }, [lowDetail]);
  const lights = useMemo(() => {
    const strands: Vec3[][] = [];
    const corners: [number, number][] = [
      [-6, -1.2],
      [6, -1.2],
      [6, 3.8],
      [-6, 3.8],
    ];
    for (let index = 0; index < 2; index += 1) {
      const [ax, az] = corners[index];
      const [bx, bz] = corners[3 - index];
      strands.push(
        Array.from({ length: 13 }, (_, step) => {
          const t = step / 12;
          return [ax + (bx - ax) * t, 3 - Math.sin(t * Math.PI) * 0.55, az + (bz - az) * t] as Vec3;
        }),
      );
    }
    return { corners, strands };
  }, []);
  return (
    <group>
      <Ground w={zone.width} d={zone.depth} c={palette.plaza} opacity={0.7} />
      {stalls.map((stall, index) => (
        <group key={index} position={[stall.x, 0, stall.z]} rotation={[0, stall.rotation, 0]}>
          <Box p={[0, 0.9, 0]} s={[2.3, 1.8, 1.6]} c={palette.structureLight} />
          <Box p={[0, 1.88, 0.05]} s={[2.4, 0.12, 1.75]} c={palette.roof} />
          <mesh position={[0, 1.75, 1.15]} rotation={[0.42, 0, 0]} castShadow>
            <boxGeometry args={[2.5, 0.08, 0.9]} />
            <meshStandardMaterial color={accents[index % accents.length]} roughness={0.7} />
          </mesh>
          <Box p={[0, 1.05, 0.81]} s={[1.7, 0.34, 0.04]} c={palette.goldBright} glow cast={false} />
        </group>
      ))}
      <Instanced items={tables}>
        <cylinderGeometry args={[0.48, 0.48, 0.84, 10]} />
        <meshStandardMaterial color={palette.boardwalk} roughness={0.8} />
      </Instanced>
      {lights.corners.map(([x, z]) => (
        <Pole key={`${x}${z}`} p={[x, z]} h={3.1} r={0.05} c={palette.metal} />
      ))}
      {lights.strands.map((points, index) => (
        <Line key={index} points={points} color={palette.goldBright} lineWidth={1.4} transparent opacity={0.85} />
      ))}
    </group>
  );
}

function SecurityHQ({ palette, zone }: StructureProps) {
  return (
    <group>
      <Ground w={zone.width + 0.8} d={zone.depth + 0.8} c={palette.restricted} />
      <Box p={[-1.6, 1.3, -0.2]} s={[4.2, 2.6, 2.6]} c={palette.structure} />
      <Box p={[-1.6, 2.66, -0.2]} s={[4.5, 0.14, 2.9]} c={palette.roof} />
      <Box p={[-1.6, 1.75, 1.12]} s={[3.6, 0.42, 0.05]} c={palette.violet} glow cast={false} />
      <Pole p={[2.4, -1.2]} h={8} r={0.07} c={palette.metal} />
      <mesh position={[2.4, 8.05, -1.2]}>
        <sphereGeometry args={[0.14, 10, 8]} />
        <meshBasicMaterial color={palette.critical} toneMapped={false} />
      </mesh>
      <Box p={[2.4, 5.6, -1.2]} s={[0.7, 0.5, 0.12]} c={palette.metal} />
      {/* foișor de supraveghere */}
      <Box p={[3.8, 2, 1]} s={[0.35, 4, 0.35]} c={palette.metal} />
      <Box p={[3.8, 4.4, 1]} s={[1.3, 0.9, 1.3]} c={palette.structureLight} />
      <Box p={[3.8, 4.45, 1.66]} s={[1, 0.3, 0.04]} c={palette.violet} glow cast={false} />
      <Box p={[1.2, 0.5, 1.6]} s={[2, 1, 1.05]} c={palette.structureLight} />
      <Box p={[1.2, 0.55, 2.13]} s={[2, 0.14, 0.02]} c={palette.violet} glow cast={false} />
    </group>
  );
}

function Toilets({ palette, lowDetail }: StructureProps) {
  const cabins = useMemo<InstanceTransform[]>(() => {
    const list: InstanceTransform[] = [];
    const perRow = lowDetail ? 4 : 6;
    for (const z of [-1.25, 1.25]) {
      for (let index = 0; index < perRow; index += 1) list.push({ position: [-3.75 + (index * 7.5) / (perRow - 1), 1.1, z] });
    }
    return list;
  }, [lowDetail]);
  const color = useMemo(() => tint(palette, "medium", 0.35), [palette]);
  return (
    <group>
      <Box p={[0, 0.06, 0]} s={[9.4, 0.12, 4.4]} c={palette.plaza} cast={false} />
      <Instanced items={cabins} castShadow>
        <boxGeometry args={[1.05, 2.2, 1.05]} />
        <meshStandardMaterial color={color} roughness={0.7} />
      </Instanced>
      <Box p={[0, 0.5, 0]} s={[6, 1, 0.45]} c={palette.metal} />
      <Box p={[0, 1.04, 0]} s={[6, 0.06, 0.5]} c={palette.cyan} glow cast={false} />
    </group>
  );
}

function Camping({ palette, zone, lowDetail }: StructureProps) {
  const [tentsA, tentsB] = useMemo(() => {
    const a: InstanceTransform[] = [];
    const b: InstanceTransform[] = [];
    const columns = lowDetail ? 5 : 7;
    const rows = lowDetail ? 4 : 5;
    for (let row = 0; row < rows; row += 1) {
      for (let column = 0; column < columns; column += 1) {
        const seed = Math.sin((row + 1) * 12.9898 + (column + 1) * 78.233) * 43758.5453;
        const jitter = seed - Math.floor(seed);
        if (jitter < 0.12) continue;
        const x = -zone.width / 2 + 1.4 + (column * (zone.width - 2.8)) / (columns - 1) + (jitter - 0.5) * 0.5;
        const z = -zone.depth / 2 + 1.4 + (row * (zone.depth - 2.8)) / (rows - 1) + (jitter - 0.5) * 0.4;
        const scale = 0.85 + jitter * 0.4;
        (jitter > 0.55 ? a : b).push({ position: [x, 0.5 * scale, z], rotation: [0, Math.PI / 4 + jitter, 0], scale: [scale, scale, scale] });
      }
    }
    return [a, b];
  }, [lowDetail, zone.width, zone.depth]);
  const colorB = useMemo(() => tint(palette, "gold", 0.4), [palette]);
  return (
    <group>
      <Ground w={zone.width} d={zone.depth} c={palette.foliageDark} opacity={0.55} />
      <Instanced items={tentsA} castShadow>
        <coneGeometry args={[0.9, 1, 4]} />
        <meshStandardMaterial color={palette.canvas} roughness={0.85} flatShading />
      </Instanced>
      <Instanced items={tentsB} castShadow>
        <coneGeometry args={[0.9, 1, 4]} />
        <meshStandardMaterial color={colorB} roughness={0.85} flatShading />
      </Instanced>
    </group>
  );
}

/**
 * Poarta de acces: arcadă cu semnalizare, culoare cu turnicheți, cabine de control
 * și garduri de coadă în exterior. Local +z = exteriorul festivalului.
 */
function Gate({ palette, width, main, queueAt }: { palette: MapPalette; width: number; main: boolean; queueAt: number }) {
  const half = width / 2;
  const lanes = main ? 6 : 4;
  const dividers = useMemo<InstanceTransform[]>(
    () => Array.from({ length: lanes + 1 }, (_, index) => ({ position: [-half + 1.6 + (index * (width - 3.2)) / lanes, 0.5, 0] })),
    [half, lanes, width],
  );
  const heads = useMemo<InstanceTransform[]>(
    () => Array.from({ length: lanes }, (_, index) => ({ position: [-half + 1.6 + ((index + 0.5) * (width - 3.2)) / lanes, 1.02, -0.6] })),
    [half, lanes, width],
  );
  const height = main ? 4.4 : 3.6;
  return (
    <group>
      <Box p={[0, 0.04, 0]} s={[width, 0.08, 3.4]} c={palette.plaza} cast={false} />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Box p={[side * (half - 0.6), height / 2, 0]} s={[1.2, height, 1.4]} c={palette.structure} />
          <Box p={[side * (half - 0.6), height + 0.06, 0]} s={[1.24, 0.12, 1.44]} c={palette.gold} glow />
          <Box p={[side * (half - 2.1), 0.9, -1.3]} s={[1.1, 1.8, 1.1]} c={palette.structureLight} />
        </group>
      ))}
      <Box p={[0, height - 0.35, 0]} s={[width - 0.2, 0.9, 0.8]} c={palette.structureLight} />
      <Box p={[0, height - 0.35, 0.42]} s={[width * 0.66, 0.46, 0.04]} c={palette.gold} glow cast={false} />
      <Instanced items={dividers}>
        <boxGeometry args={[0.12, 1, 2.6]} />
        <meshStandardMaterial color={palette.metal} metalness={0.4} roughness={0.5} />
      </Instanced>
      <Instanced items={heads}>
        <boxGeometry args={[0.3, 0.12, 0.3]} />
        <meshBasicMaterial color={palette.done} toneMapped={false} />
      </Instanced>
      {[queueAt, queueAt + 0.8, queueAt + 1.6].map((z, index) => (
        <Box
          key={z}
          p={[index % 2 ? 0.8 : -0.8, 0.35, z]}
          s={[width - 3.4, 0.7, 0.06]}
          c={palette.metal}
          cast={false}
          opacity={0.7}
        />
      ))}
    </group>
  );
}

function Pavilion({ palette, zone }: StructureProps) {
  const height = Math.max(1.5, zone.height * 0.7);
  return (
    <Gable
      p={[0, 0, 0]}
      w={zone.width * 0.7}
      d={zone.depth * 0.6}
      h={height}
      wall={zone.kind === "scena" ? palette.structure : palette.structureLight}
      roof={palette.roof}
    />
  );
}

// ---- Asamblare --------------------------------------------------------------------------

/** Modelul fiecărei zone; poziția (în spațiul hărții) poate diferi de centrul zonei, ex. porțile stau pe gard. */
const MODELS: Record<string, { render: (props: StructureProps) => ReactNode; at?: [number, number]; rotation?: number }> = {
  "main-stage": { render: (props) => <MainStage {...props} /> },
  "sunset-stage": { render: (props) => <SunsetStage {...props} /> },
  "tech-stage": { render: (props) => <ArenaStage {...props} /> },
  backstage: { render: (props) => <Backstage {...props} /> },
  "medical-plaja": { render: (props) => <MedicalBeach {...props} /> },
  medical: { render: (props) => <MedicalCentral {...props} /> },
  "beach-bar": { render: (props) => <BeachBar {...props} /> },
  "food-court": { render: (props) => <FoodCourt {...props} /> },
  "pc-securitate": { render: (props) => <SecurityHQ {...props} /> },
  "toalete-est": { render: (props) => <Toilets {...props} /> },
  camping: { render: (props) => <Camping {...props} /> },
  "poarta-a": { render: ({ palette }) => <Gate palette={palette} width={12} main queueAt={5.2} /> },
  "poarta-b": { render: ({ palette }) => <Gate palette={palette} width={6} main={false} queueAt={2.6} />, at: [95.2, 46], rotation: Math.PI / 2 },
  "poarta-c": { render: ({ palette }) => <Gate palette={palette} width={10} main={false} queueAt={4.2} /> },
};

function fallbackModel(props: StructureProps) {
  if (props.zone.kind === "intrare") return <Gate palette={props.palette} width={props.zone.width} main={false} queueAt={props.zone.depth / 2 + 1} />;
  return <Pavilion {...props} />;
}

export const Structures = memo(function Structures({ palette, lowDetail }: { palette: MapPalette; lowDetail: boolean }) {
  return (
    <group>
      {ZONES.map((zone) => {
        const model = MODELS[zone.id];
        const [x, y] = model?.at ?? [zone.x, zone.y];
        const props = { zone, palette, lowDetail };
        return (
          <group key={zone.id} position={toWorld(x, y)} rotation={[0, model?.rotation ?? 0, 0]}>
            {model ? model.render(props) : fallbackModel(props)}
          </group>
        );
      })}
    </group>
  );
});
