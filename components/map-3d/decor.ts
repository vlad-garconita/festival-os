import { ZONES } from "@/lib/mock-data";
import { BEACH_END_Y, LAND, PATH_EDGES, PATH_NODES, ROAD_WIDTH, type MapPoint, zoneContains } from "./layout";

// Amplasarea decorului (copaci, palmieri, stâlpi de iluminat, gard). Totul e determinist:
// același layout la fiecare încărcare, fără să depindă de date.

export interface Placement {
  x: number;
  y: number;
  /** rotație în jurul axei verticale */
  rotation: number;
  scale: number;
}

function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function distanceToSegment(point: MapPoint, a: MapPoint, b: MapPoint) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(point[0] - (a[0] + t * dx), point[1] - (a[1] + t * dy));
}

function nearRoad(point: MapPoint, clearance: number) {
  return PATH_EDGES.some(
    ({ from, to, kind }) => distanceToSegment(point, PATH_NODES[from], PATH_NODES[to]) < ROAD_WIDTH[kind] / 2 + clearance,
  );
}

/** Zone libere: în afara zonelor (plus publicul din fața scenelor) și departe de alei. */
const KEEP_CLEAR: { x: number; y: number; width: number; depth: number }[] = [
  { x: 50, y: 24, width: 26, depth: 16 }, // publicul Scenei Principale
  { x: 28, y: 25, width: 12, depth: 10 }, // publicul Scenei Sunset
];

function isFree(point: MapPoint, margin: number) {
  if (point[0] < LAND.minX + 3 || point[0] > LAND.maxX - 3 || point[1] < LAND.minY + 3 || point[1] > LAND.maxY - 4.5) return false;
  if (ZONES.some((zone) => zoneContains(zone, point[0], point[1], margin + 1.2))) return false;
  if (KEEP_CLEAR.some((area) => Math.abs(point[0] - area.x) < area.width / 2 && Math.abs(point[1] - area.y) < area.depth / 2)) return false;
  return !nearRoad(point, margin + 0.4);
}

function scatter(seed: number, count: number, accept: (point: MapPoint) => boolean, spacing: number) {
  const next = random(seed);
  const placed: Placement[] = [];
  for (let attempt = 0; attempt < count * 40 && placed.length < count; attempt += 1) {
    const point: MapPoint = [LAND.minX + next() * (LAND.maxX - LAND.minX), LAND.minY + next() * (LAND.maxY - LAND.minY)];
    if (!accept(point)) continue;
    if (placed.some((item) => Math.hypot(item.x - point[0], item.y - point[1]) < spacing)) continue;
    placed.push({ x: point[0], y: point[1], rotation: next() * Math.PI * 2, scale: 0.8 + next() * 0.45 });
  }
  return placed;
}

export function palmPlacements(count: number) {
  return scatter(11, count, (point) => point[1] < BEACH_END_Y - 1 && point[1] > LAND.minY + 4 && isFree(point, 0.8), 3.2);
}

export function treePlacements(count: number) {
  return scatter(29, count, (point) => point[1] > BEACH_END_Y + 2 && isFree(point, 0.8), 2.6);
}

/** Dune joase pe plajă, între zone. */
export function dunePlacements(count: number) {
  return scatter(47, count, (point) => point[1] < BEACH_END_Y - 2 && point[1] > LAND.minY + 3 && isFree(point, 2.2), 8);
}

/** Stâlpi de iluminat de-a lungul aleilor principale și al pasarelei, pe ambele părți alternativ. */
export function lampPlacements(step: number) {
  const placed: Placement[] = [];
  for (const { from, to, kind } of PATH_EDGES) {
    if (kind === "secundar") continue;
    const a = PATH_NODES[from];
    const b = PATH_NODES[to];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nx = -(b[1] - a[1]) / length;
    const ny = (b[0] - a[0]) / length;
    const offset = ROAD_WIDTH[kind] / 2 + 0.5;
    for (let distance = step / 2, index = 0; distance < length; distance += step, index += 1) {
      const side = index % 2 === 0 ? 1 : -1;
      const x = a[0] + ((b[0] - a[0]) * distance) / length + nx * offset * side;
      const y = a[1] + ((b[1] - a[1]) * distance) / length + ny * offset * side;
      if (ZONES.some((zone) => zoneContains(zone, x, y, 0.4))) continue;
      placed.push({ x, y, rotation: Math.atan2(nx * side, ny * side), scale: 1 });
    }
  }
  return placed;
}

/** Perimetrul festivalului, cu goluri la cele trei intrări. Segmente de gard în spațiul hărții. */
export const PERIMETER: { from: MapPoint; to: MapPoint }[] = [
  { from: [2, 3], to: [98, 3] }, // spre mare
  { from: [2, 3], to: [2, 62.5] }, // vest
  { from: [98, 3], to: [98, 43.2] }, // est, până la Intrarea Est
  { from: [98, 48.8], to: [98, 62.5] },
  { from: [2, 62.5], to: [18.6, 62.5] }, // sud, cu golurile intrărilor
  { from: [29.4, 62.5], to: [43.6, 62.5] },
  { from: [56.4, 62.5], to: [98, 62.5] },
];

/** Gardul interior care închide zona de backstage (acces restricționat). */
export const RESTRICTED_FENCES: { from: MapPoint; to: MapPoint }[] = [
  { from: [70.4, 4.8], to: [85.6, 4.8] },
  { from: [85.6, 4.8], to: [85.6, 13.2] },
  { from: [85.6, 13.2], to: [80, 13.2] },
  { from: [76, 13.2], to: [70.4, 13.2] },
  { from: [70.4, 13.2], to: [70.4, 4.8] },
];

/** Stâlpi de gard de-a lungul unor segmente, la distanța `step`. */
export function fencePosts(segments: readonly { from: MapPoint; to: MapPoint }[], step: number): MapPoint[] {
  const posts: MapPoint[] = [];
  for (const { from, to } of segments) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    const count = Math.max(1, Math.round(length / step));
    for (let index = 0; index <= count; index += 1) {
      posts.push([from[0] + ((to[0] - from[0]) * index) / count, from[1] + ((to[1] - from[1]) * index) / count]);
    }
  }
  return posts;
}
