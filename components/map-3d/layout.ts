import { MAP_SIZE, TEAMS, ZONES } from "@/lib/mock-data";
import type { Incident, MapPosition, Severity, Team, Zone } from "@/lib/types";

// =====================================================================================
// Geometria fictivă a festivalului, derivată din ZONES (lib/mock-data.ts).
// Spațiul hărții: x ∈ [0, 100] de la vest la est, y ∈ [0, 66] de la nord (marea) la sud.
// Spațiul 3D: x_lume = x − 50, z_lume = y − 33, y_lume = înălțimea. Marea e la −z.
// Un incident cu `position` stă exact unde a pus raportorul pinul; restul sunt localizate doar la nivel de zonă.
// =====================================================================================

export type MapPoint = readonly [x: number, y: number];

/** Linia țărmului (y pe hartă): la nord de ea e marea. */
export const SHORE_Y = 1.5;
/** Unde se termină plaja și începe promenada (doar culoare de teren). */
export const BEACH_END_Y = 30;
export const LAND = { minX: 0, maxX: MAP_SIZE.width, minY: SHORE_Y, maxY: 65 } as const;

export function toWorld(x: number, y: number, height = 0): [number, number, number] {
  return [x - MAP_SIZE.width / 2, height, y - MAP_SIZE.depth / 2];
}

export const ZONE_BY_ID = new Map(ZONES.map((zone) => [zone.id, zone]));

export function zoneContains(zone: Zone, x: number, y: number, margin = 0) {
  return Math.abs(x - zone.x) <= zone.width / 2 + margin && Math.abs(y - zone.y) <= zone.depth / 2 + margin;
}

/** Zonele cu acces controlat (folosite pentru gard și legendă). */
export const RESTRICTED_ZONE_IDS = new Set(["backstage", "pc-securitate"]);

// ---- Rețeaua de alei -------------------------------------------------------------------

export type RoadKind = "principal" | "secundar" | "promenada";

export const PATH_NODES: Record<string, MapPoint> = {
  gMain: [50, 56],
  c49: [50, 49],
  c34: [50, 34],
  c18: [50, 18],
  w34: [24, 34],
  w46: [24, 46],
  w49: [24, 49],
  w57: [24, 57],
  ww34: [16, 34],
  sun: [23, 26],
  sec49: [37, 49],
  med34: [36, 34],
  fc34: [66, 34],
  e34: [76, 34],
  ee34: [84, 34],
  arena: [84, 30.5],
  e46: [76, 46],
  t46: [80, 46],
  gb46: [90, 46],
  t54: [80, 54],
  bw14: [14, 18],
  bw26: [26, 18],
  bw68: [68, 18],
  bw78: [78, 18],
  bw86: [86, 18],
};

export interface PathEdge {
  from: string;
  to: string;
  kind: RoadKind;
}

const edge = (from: string, to: string, kind: RoadKind): PathEdge => ({ from, to, kind });

export const PATH_EDGES: PathEdge[] = [
  // Axa principală: intrarea → promenada → plaja
  edge("gMain", "c49", "principal"),
  edge("c49", "c34", "principal"),
  edge("c34", "c18", "principal"),
  // Promenada est-vest
  edge("ww34", "w34", "principal"),
  edge("w34", "med34", "principal"),
  edge("med34", "c34", "principal"),
  edge("c34", "fc34", "principal"),
  edge("fc34", "e34", "principal"),
  edge("e34", "ee34", "principal"),
  edge("ee34", "arena", "secundar"),
  edge("w34", "sun", "secundar"),
  // Latura de vest (camping)
  edge("w34", "w46", "secundar"),
  edge("w46", "w49", "secundar"),
  edge("w49", "w57", "secundar"),
  edge("w49", "sec49", "secundar"),
  edge("sec49", "c49", "secundar"),
  // Latura de est (intrarea est, toalete)
  edge("e34", "e46", "secundar"),
  edge("e46", "t46", "secundar"),
  edge("t46", "gb46", "secundar"),
  edge("t46", "t54", "secundar"),
  // Pasarela de pe plajă
  edge("bw14", "bw26", "promenada"),
  edge("bw26", "c18", "promenada"),
  edge("c18", "bw68", "promenada"),
  edge("bw68", "bw78", "promenada"),
  edge("bw78", "bw86", "promenada"),
];

export const ROAD_WIDTH: Record<RoadKind, number> = { principal: 2.6, secundar: 1.7, promenada: 2.1 };

/** Cum se ajunge din rețea în fiecare zonă: nodul de rețea și punctul de acces de pe marginea zonei. */
export const ZONE_ACCESS: Record<string, { node: string; door: MapPoint }> = {
  "main-stage": { node: "c18", door: [50, 17] },
  "sunset-stage": { node: "sun", door: [21.2, 25] },
  "tech-stage": { node: "arena", door: [84, 30] },
  backstage: { node: "bw78", door: [78, 12.5] },
  "medical-nord": { node: "bw26", door: [26, 13] },
  "bar-central": { node: "bw68", door: [68, 19] },
  "food-court": { node: "fc34", door: [66, 36.5] },
  medical: { node: "med34", door: [36, 37.5] },
  "pc-securitate": { node: "sec49", door: [37, 52.5] },
  "toalete-est": { node: "t54", door: [80, 54.5] },
  camping: { node: "w46", door: [20, 46] },
  "poarta-a": { node: "gMain", door: [50, 56] },
  "poarta-b": { node: "gb46", door: [90, 46] },
  "poarta-c": { node: "w57", door: [24, 57] },
};

function distance(a: MapPoint, b: MapPoint) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Cel mai scurt drum pe alei (Dijkstra) din nodurile de pornire, fiecare cu distanța deja parcursă până la el. */
function shortestPath(starts: ReadonlyMap<string, number>, target: string): string[] | null {
  const neighbours = new Map<string, { id: string; cost: number }[]>();
  for (const { from: a, to: b } of PATH_EDGES) {
    const cost = distance(PATH_NODES[a], PATH_NODES[b]);
    neighbours.set(a, [...(neighbours.get(a) ?? []), { id: b, cost }]);
    neighbours.set(b, [...(neighbours.get(b) ?? []), { id: a, cost }]);
  }

  const dist = new Map<string, number>(starts);
  const previous = new Map<string, string>();
  const pending = new Set(Object.keys(PATH_NODES));
  while (pending.size > 0) {
    let current: string | null = null;
    for (const id of pending) {
      if (dist.has(id) && (current === null || dist.get(id)! < dist.get(current)!)) current = id;
    }
    if (current === null || current === target) break;
    pending.delete(current);
    for (const next of neighbours.get(current) ?? []) {
      const candidate = dist.get(current)! + next.cost;
      if (candidate < (dist.get(next.id) ?? Infinity)) {
        dist.set(next.id, candidate);
        previous.set(next.id, current);
      }
    }
  }
  if (!dist.has(target)) return null;

  const nodes: string[] = [target];
  while (previous.has(nodes[0])) nodes.unshift(previous.get(nodes[0])!);
  return nodes;
}

/**
 * Cel mai scurt drum pe alei între două zone.
 * Întoarce punctele traseului, de la ușa zonei de plecare la ușa zonei de sosire, sau null.
 */
export function routeBetweenZones(fromZoneId: string, toZoneId: string): MapPoint[] | null {
  const from = ZONE_ACCESS[fromZoneId];
  const to = ZONE_ACCESS[toZoneId];
  if (!from || !to || fromZoneId === toZoneId) return null;
  const nodes = shortestPath(new Map([[from.node, 0]]), to.node);
  return nodes && [from.door, ...nodes.map((id) => PATH_NODES[id]), to.door];
}

/** Drumul de la un punct oarecare (ex. GPS) până la ușa unei zone: întâi spre cea mai apropiată alee, apoi pe alei. */
export function routeFromPoint(from: MapPoint, toZoneId: string): MapPoint[] | null {
  const to = ZONE_ACCESS[toZoneId];
  if (!to) return null;
  const nearest = PATH_EDGES.map((path) => {
    const [a, b] = [PATH_NODES[path.from], PATH_NODES[path.to]];
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.max(0, Math.min(1, ((from[0] - a[0]) * dx + (from[1] - a[1]) * dy) / (dx * dx + dy * dy)));
    const point: MapPoint = [a[0] + dx * t, a[1] + dy * t];
    return { path, point, gap: distance(from, point) };
  }).reduce((best, item) => (item.gap < best.gap ? item : best));
  const starts = new Map([nearest.path.from, nearest.path.to].map((id) => [id, distance(nearest.point, PATH_NODES[id])]));
  const nodes = shortestPath(starts, to.node);
  return nodes && [from, nearest.point, ...nodes.map((id) => PATH_NODES[id]), to.door];
}

export function routeLength(points: readonly MapPoint[]) {
  let total = 0;
  for (let index = 1; index < points.length; index += 1) total += distance(points[index - 1], points[index]);
  return total;
}

// ---- Plasarea marcajelor ----------------------------------------------------------------

export interface PlacedIncident {
  incident: Incident;
  zone: Zone;
  /** pinul raportorului dacă `exact`, altfel un punct din zonă, doar pentru afișare */
  point: MapPoint;
  exact: boolean;
}

export interface PlacedTeam {
  team: Team;
  zone: Zone;
  point: MapPoint;
  /** locul în rândul de insigne de la aceeași ușă: 0 = centrat, -0.5 și 0.5 = două echipe alăturate */
  slot: number;
}

/** Zona în care cade un punct sau, pe alei, cea mai apropiată. */
export function nearestZone({ x, y }: MapPosition): Zone {
  const gap = (zone: Zone) =>
    Math.hypot(Math.max(0, Math.abs(x - zone.x) - zone.width / 2), Math.max(0, Math.abs(y - zone.y) - zone.depth / 2));
  return ZONES.reduce((best, zone) => (gap(zone) < gap(best) ? zone : best));
}

/** Răsfiră n marcaje într-o grilă centrată în zonă, fără să iasă din ea. */
function spread(zone: Zone, count: number, index: number, spacing = 3.2): MapPoint {
  const columns = Math.max(1, Math.min(count, Math.floor((zone.width - 1) / spacing) + 1));
  const rows = Math.ceil(count / columns);
  const stepX = Math.min(spacing, (zone.width - 1.5) / Math.max(1, columns - 1));
  const stepY = Math.min(spacing, (zone.depth - 1.5) / Math.max(1, rows - 1));
  const row = Math.floor(index / columns);
  const inRow = row === rows - 1 ? count - row * columns : columns;
  const column = index % columns;
  return [zone.x + (column - (inRow - 1) / 2) * stepX, zone.y + (row - (rows - 1) / 2) * stepY];
}

/**
 * Incidentele deschise care au o zonă cunoscută primesc un punct în zona lor.
 * Cele cu `zoneId` necunoscut nu primesc coordonate inventate: ajung în `unlocated`.
 */
export function placeIncidents(incidents: readonly Incident[]) {
  const open = incidents.filter((incident) => incident.status !== "rezolvat");
  const byZone = new Map<string, Incident[]>();
  const unlocated: Incident[] = [];
  for (const incident of open) {
    if (!ZONE_BY_ID.has(incident.zoneId)) unlocated.push(incident);
    else byZone.set(incident.zoneId, [...(byZone.get(incident.zoneId) ?? []), incident]);
  }
  const placed: PlacedIncident[] = [];
  for (const [zoneId, all] of byZone) {
    const zone = ZONE_BY_ID.get(zoneId)!;
    const items = all.filter((incident) => !incident.position);
    for (const incident of all) {
      if (incident.position) placed.push({ incident, zone, point: [incident.position.x, incident.position.y], exact: true });
    }
    // ordine stabilă, ca marcajele să nu sară când se schimbă statusul
    const sorted = [...items].sort((a, b) => a.id.localeCompare(b.id));
    sorted.forEach((incident, index) => placed.push({ incident, zone, point: spread(zone, sorted.length, index), exact: false }));
  }
  return { placed, unlocated };
}

/** Echipele apar la postul alocat (`Team.zoneId`), la ușa zonei, de unde pornesc și traseele. */
export function placeTeams(teams: readonly Team[] = TEAMS): PlacedTeam[] {
  const byZone = new Map<string, Team[]>();
  for (const team of teams) byZone.set(team.zoneId, [...(byZone.get(team.zoneId) ?? []), team]);
  const placed: PlacedTeam[] = [];
  for (const [zoneId, items] of byZone) {
    const zone = ZONE_BY_ID.get(zoneId);
    if (!zone) continue;
    const point = ZONE_ACCESS[zoneId]?.door ?? ([zone.x, zone.y + zone.depth / 2] as const);
    items.forEach((team, index) => placed.push({ team, zone, point, slot: index - (items.length - 1) / 2 }));
  }
  return placed;
}

/** De la câți pixeli pe unitate încolo marcajele nu mai cresc, ca să nu acopere locul când mărești mult. */
const MARKER_FULL_ZOOM = 26;

/** Cât se micșorează marcajele la zoomul dat al camerei (pixeli pe unitate). */
export function markerScale(zoom: number) {
  return Math.min(1, MARKER_FULL_ZOOM / zoom);
}

/** Înălțimea la care plutește un marcaj deasupra zonei, sau aproape de sol dacă pinul e în afara ei. */
export function markerHeight({ zone, point }: PlacedIncident) {
  if (!zoneContains(zone, point[0], point[1], 1)) return 3;
  return zone.kind === "scena" ? zone.height + 3 : zone.height + 2.2;
}

/** Mărimea capului marcajului de incident (folosită și pentru poziția etichetei). */
export function incidentMarkerSize(severity: Severity | null, selected: boolean) {
  return (severity === "critica" ? 0.95 : severity === "ridicata" ? 0.85 : 0.68) * (selected ? 1.3 : 1);
}
