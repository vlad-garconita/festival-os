"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { DoubleSide, type Mesh } from "three";
import {
  dunePlacements,
  fencePosts,
  lampPlacements,
  palmPlacements,
  PERIMETER,
  RESTRICTED_FENCES,
  treePlacements,
} from "../decor";
import { BEACH_END_Y, LAND, PATH_EDGES, PATH_NODES, ROAD_WIDTH, SHORE_Y, toWorld, ZONE_ACCESS, ZONE_BY_ID } from "../layout";
import type { MapPalette } from "../palette";
import { Instanced, Segment, type InstanceTransform } from "./primitives";

export interface DetailProps {
  palette: MapPalette;
  /** "mobile" = mai puține obiecte decorative */
  lowDetail: boolean;
  animate: boolean;
}

const SLAB_THICKNESS = 3;

/** Terenul ca o machetă: placa de uscat cu marginile vizibile, plaja, promenada și marea. */
export function Terrain({ palette, lowDetail, animate }: DetailProps) {
  const landWidth = LAND.maxX - LAND.minX;
  const landDepth = LAND.maxY - LAND.minY;
  const [cx, , cz] = toWorld((LAND.minX + LAND.maxX) / 2, (LAND.minY + LAND.maxY) / 2);
  const beachDepth = BEACH_END_Y - LAND.minY;
  const promenadeDepth = LAND.maxY - BEACH_END_Y;
  const seaDepth = 26;
  const [, , shoreZ] = toWorld(0, SHORE_Y);

  const dunes = useMemo<InstanceTransform[]>(
    () =>
      dunePlacements(lowDetail ? 4 : 8).map((dune) => {
        const [x, , z] = toWorld(dune.x, dune.y);
        return { position: [x, -0.35, z], rotation: [0, dune.rotation, 0], scale: [3.4 * dune.scale, 0.85 * dune.scale, 2.2 * dune.scale] };
      }),
    [lowDetail],
  );

  return (
    <group>
      {/* placa de uscat */}
      <mesh position={[cx, -SLAB_THICKNESS / 2, cz]} receiveShadow>
        <boxGeometry args={[landWidth, SLAB_THICKNESS, landDepth]} />
        <meshStandardMaterial color={palette.soil} roughness={1} />
      </mesh>
      {/* plaja */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0.005, shoreZ + beachDepth / 2]} receiveShadow>
        <planeGeometry args={[landWidth, beachDepth]} />
        <meshStandardMaterial color={palette.sand} roughness={1} />
      </mesh>
      {/* promenada */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, 0.005, shoreZ + beachDepth + promenadeDepth / 2]} receiveShadow>
        <planeGeometry args={[landWidth, promenadeDepth]} />
        <meshStandardMaterial color={palette.promenade} roughness={1} />
      </mesh>
      {/* bordura dintre plajă și promenadă: o treaptă joasă */}
      <mesh position={[cx, 0.09, shoreZ + beachDepth]} receiveShadow>
        <boxGeometry args={[landWidth, 0.18, 0.5]} />
        <meshStandardMaterial color={palette.structureLight} roughness={0.9} />
      </mesh>
      {/* dunele */}
      <Instanced items={dunes} receiveShadow>
        <sphereGeometry args={[1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={palette.sandDune} roughness={1} />
      </Instanced>
      {/* malul în pantă spre apă */}
      <mesh position={[cx, -0.45, shoreZ - 1.1]} rotation={[-Math.PI / 2 + 0.36, 0, 0]} receiveShadow>
        <planeGeometry args={[landWidth, 2.4]} />
        <meshStandardMaterial color={palette.sandDune} roughness={1} />
      </mesh>
      {/* marea, ca un volum de apă tăiat la marginea machetei */}
      <mesh position={[cx, -0.75 - (SLAB_THICKNESS - 0.75) / 2, shoreZ - seaDepth / 2]}>
        <boxGeometry args={[landWidth, SLAB_THICKNESS - 0.75, seaDepth]} />
        <meshStandardMaterial color={palette.seaDeep} roughness={0.4} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[cx, -0.74, shoreZ - seaDepth / 2]}>
        <planeGeometry args={[landWidth, seaDepth]} />
        <meshStandardMaterial color={palette.sea} roughness={0.25} metalness={0.15} transparent opacity={0.94} />
      </mesh>
      <Surf palette={palette} animate={animate} shoreZ={shoreZ} width={landWidth} cx={cx} />
    </group>
  );
}

/** Spuma valurilor: trei benzi subțiri care se apropie încet de țărm. */
function Surf({ palette, animate, shoreZ, width, cx }: { palette: MapPalette; animate: boolean; shoreZ: number; width: number; cx: number }) {
  const refs = useRef<(Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    if (!animate) return;
    refs.current.forEach((mesh, index) => {
      if (!mesh) return;
      const phase = (clock.elapsedTime * 0.12 + index / 3) % 1;
      mesh.position.z = shoreZ - 1.6 - (1 - phase) * 6;
      const material = mesh.material as { opacity: number };
      material.opacity = Math.sin(phase * Math.PI) * 0.45;
    });
  });
  return (
    <group>
      {[0, 1, 2].map((index) => (
        <mesh
          key={index}
          ref={(mesh) => {
            refs.current[index] = mesh;
          }}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[cx, -0.72, shoreZ - 2 - index * 2]}
        >
          <planeGeometry args={[width, 0.22]} />
          <meshBasicMaterial color={palette.foam} transparent opacity={animate ? 0 : 0.3} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Aleile, pasarela de lemn de pe plajă și potecile de acces în zone. */
export function Roads({ palette }: { palette: MapPalette }) {
  const caps = useMemo(() => {
    const widths = new Map<string, { width: number; boardwalk: boolean }>();
    for (const { from, to, kind } of PATH_EDGES) {
      for (const id of [from, to]) {
        const current = widths.get(id);
        if (!current || ROAD_WIDTH[kind] > current.width) widths.set(id, { width: ROAD_WIDTH[kind], boardwalk: kind === "promenada" });
      }
    }
    return [...widths.entries()];
  }, []);

  return (
    <group>
      {PATH_EDGES.map(({ from, to, kind }) => (
        <Segment
          key={`${from}-${to}`}
          from={PATH_NODES[from]}
          to={PATH_NODES[to]}
          width={ROAD_WIDTH[kind]}
          height={kind === "promenada" ? 0.16 : 0.06}
          color={kind === "promenada" ? palette.boardwalk : palette.road}
          receiveShadow
        />
      ))}
      {/* marginile aleilor principale */}
      {PATH_EDGES.filter((item) => item.kind === "principal").map(({ from, to }) => (
        <Segment
          key={`edge-${from}-${to}`}
          from={PATH_NODES[from]}
          to={PATH_NODES[to]}
          width={ROAD_WIDTH.principal + 0.4}
          height={0.03}
          color={palette.roadEdge}
        />
      ))}
      {caps.map(([id, { width, boardwalk }]) => {
        const [x, , z] = toWorld(...PATH_NODES[id]);
        return (
          <mesh key={id} position={[x, boardwalk ? 0.08 : 0.03, z]} receiveShadow>
            <cylinderGeometry args={[width / 2, width / 2, boardwalk ? 0.16 : 0.06, 20]} />
            <meshStandardMaterial color={boardwalk ? palette.boardwalk : palette.road} roughness={0.9} />
          </mesh>
        );
      })}
      {Object.entries(ZONE_ACCESS).map(([zoneId, { node, door }]) =>
        ZONE_BY_ID.has(zoneId) ? (
          <Segment key={zoneId} from={PATH_NODES[node]} to={door} width={1.1} height={0.05} color={palette.road} receiveShadow />
        ) : null,
      )}
    </group>
  );
}

/** Zonele de public din fața scenelor: nisip bătătorit, delimitat. */
export function AudienceAreas({ palette }: { palette: MapPalette }) {
  const areas = [
    { x: 50, y: 23.5, width: 25, depth: 13 },
    { x: 28, y: 25, width: 12, depth: 9 },
  ];
  return (
    <group>
      {areas.map((area) => {
        const [x, , z] = toWorld(area.x, area.y);
        return (
          <mesh key={`${area.x}-${area.y}`} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.015, z]} receiveShadow>
            <planeGeometry args={[area.width, area.depth]} />
            <meshStandardMaterial color={palette.plaza} roughness={1} transparent opacity={0.55} depthWrite={false} />
          </mesh>
        );
      })}
    </group>
  );
}

/** Gardul perimetral și cel al zonei restricționate: stâlpi instanțiați + panouri de plasă. */
export function Fences({ palette, lowDetail }: Pick<DetailProps, "palette" | "lowDetail">) {
  const posts = useMemo<InstanceTransform[]>(
    () =>
      fencePosts([...PERIMETER, ...RESTRICTED_FENCES], lowDetail ? 3.2 : 1.8).map(([px, py]) => {
        const [x, , z] = toWorld(px, py);
        return { position: [x, 0.6, z], scale: [0.13, 1.2, 0.13] };
      }),
    [lowDetail],
  );
  return (
    <group>
      <Instanced items={posts}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color={palette.metal} roughness={0.6} metalness={0.3} />
      </Instanced>
      {PERIMETER.map(({ from, to }) => (
        <Segment key={`p-${from}-${to}`} from={from} to={to} width={0.04} height={1.05} elevation={0.05} color={palette.metal} opacity={0.32} />
      ))}
      {RESTRICTED_FENCES.map(({ from, to }) => (
        <Segment key={`r-${from}-${to}`} from={from} to={to} width={0.05} height={1.1} elevation={0.05} color={palette.critical.getStyle()} opacity={0.28} />
      ))}
    </group>
  );
}

/** Palmieri pe plajă, copaci pe promenadă, stâlpi de iluminat de-a lungul aleilor. */
export function Vegetation({ palette, lowDetail }: Pick<DetailProps, "palette" | "lowDetail">) {
  const { palmTrunks, palmCrowns, treeTrunks, treeCrowns, lampPoles, lampHeads } = useMemo(() => {
    const palms = palmPlacements(lowDetail ? 14 : 30);
    const trees = treePlacements(lowDetail ? 12 : 30);
    const lamps = lampPlacements(lowDetail ? 13 : 7.5);
    const at = (x: number, y: number, height: number) => toWorld(x, y, height);
    return {
      palmTrunks: palms.map<InstanceTransform>((palm) => ({
        position: at(palm.x, palm.y, 1.4 * palm.scale),
        rotation: [0.12 * Math.cos(palm.rotation), 0, 0.12 * Math.sin(palm.rotation)],
        scale: [palm.scale, palm.scale, palm.scale],
      })),
      palmCrowns: palms.map<InstanceTransform>((palm) => ({
        position: at(palm.x + 0.17 * Math.sin(palm.rotation) * palm.scale, palm.y - 0.17 * Math.cos(palm.rotation) * palm.scale, 2.85 * palm.scale),
        rotation: [0, palm.rotation, 0],
        scale: [palm.scale, palm.scale * 0.55, palm.scale],
      })),
      treeTrunks: trees.map<InstanceTransform>((tree) => ({
        position: at(tree.x, tree.y, 0.6 * tree.scale),
        scale: [tree.scale, tree.scale, tree.scale],
      })),
      treeCrowns: trees.map<InstanceTransform>((tree) => ({
        position: at(tree.x, tree.y, 1.75 * tree.scale),
        rotation: [0, tree.rotation, 0],
        scale: [1.05 * tree.scale, 1.2 * tree.scale, 1.05 * tree.scale],
      })),
      lampPoles: lamps.map<InstanceTransform>((lamp) => ({ position: at(lamp.x, lamp.y, 1.6) })),
      lampHeads: lamps.map<InstanceTransform>((lamp) => ({ position: at(lamp.x, lamp.y, 3.25), rotation: [0, lamp.rotation, 0] })),
    };
  }, [lowDetail]);

  return (
    <group>
      <Instanced items={palmTrunks} castShadow={!lowDetail}>
        <cylinderGeometry args={[0.1, 0.17, 2.8, 6]} />
        <meshStandardMaterial color={palette.trunk} roughness={1} flatShading />
      </Instanced>
      <Instanced items={palmCrowns} castShadow={!lowDetail}>
        <coneGeometry args={[1.4, 0.9, 7, 1, true]} />
        <meshStandardMaterial color={palette.foliage} roughness={0.9} flatShading side={DoubleSide} />
      </Instanced>
      <Instanced items={treeTrunks}>
        <cylinderGeometry args={[0.1, 0.14, 1.2, 6]} />
        <meshStandardMaterial color={palette.trunk} roughness={1} />
      </Instanced>
      <Instanced items={treeCrowns} castShadow={!lowDetail}>
        <icosahedronGeometry args={[0.95, 0]} />
        <meshStandardMaterial color={palette.foliageDark} roughness={0.95} flatShading />
      </Instanced>
      <Instanced items={lampPoles}>
        <cylinderGeometry args={[0.05, 0.07, 3.2, 6]} />
        <meshStandardMaterial color={palette.metal} roughness={0.5} metalness={0.4} />
      </Instanced>
      <Instanced items={lampHeads}>
        <boxGeometry args={[0.5, 0.12, 0.26]} />
        <meshBasicMaterial color={palette.accentStrong} toneMapped={false} />
      </Instanced>
    </group>
  );
}
