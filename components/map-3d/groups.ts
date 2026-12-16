import type { DepartmentId, Incident, Severity } from "@/lib/types";
import { isUncovered } from "@/lib/dispatch/crews";
import { markerScale, type MapPoint, type PlacedIncident } from "./layout";

// La sute de incidente nu încape câte un marcaj pentru fiecare. Cele apropiate pe ecran devin o singură bulă,
// iar numărul de bule depinde de mărimea hărții, nu de numărul de incidente. Folosit și de harta 3D, și de planul 2D.

/** Gravitatea arătată pe hartă. Un incident neanalizat poate fi oricât de grav, deci are nivelul lui, nu „scăzută”. */
export type Level = Severity | "neanalizat";

/** De la cel care cere atenție primul. */
export const LEVELS: readonly Level[] = ["critica", "ridicata", "neanalizat", "medie", "scazuta"];

export const levelOf = (incident: Incident): Level => incident.triage?.severity ?? "neanalizat";

export interface MapFilter {
  /** gol = toate */
  levels: readonly Level[];
  departmentId: DepartmentId | null;
  /** doar cele analizate, care așteaptă aprobarea; același filtru ca în lista de lângă hartă */
  decision: boolean;
}

export const NO_FILTER: MapFilter = { levels: [], departmentId: null, decision: false };

export const isFiltering = (filter: MapFilter) => filter.decision || filter.levels.length > 0 || filter.departmentId !== null;

/** Un incident neanalizat nu are încă departament, deci rămâne la vedere pentru toate: poate fi al oricăruia. */
export const inDepartment = (incident: Incident, departmentId: DepartmentId | null) =>
  departmentId === null || incident.triage === null || incident.triage.departmentId === departmentId;

export const awaitsDecision = (incident: Incident) => incident.status === "analizat";

export const matchesFilter = (incident: Incident, { levels, departmentId, decision }: MapFilter) =>
  (!decision || awaitsDecision(incident)) && inDepartment(incident, departmentId) && (levels.length === 0 || levels.includes(levelOf(incident)));

export function countLevels(incidents: readonly Incident[]): Record<Level, number> {
  const counts: Record<Level, number> = { critica: 0, ridicata: 0, neanalizat: 0, medie: 0, scazuta: 0 };
  for (const incident of incidents) counts[levelOf(incident)] += 1;
  return counts;
}

/** De unde se uită camera: pixeli pe unitate și cele două unghiuri. */
export interface MapView {
  zoom: number;
  polar: number;
  azimuth: number;
}

/** Distanța minimă dintre centrele a două bule, în pixeli: cât cea mai mare, plus loc de nume și de echipe între ele. */
export const BUBBLE_GAP = 64;

export interface IncidentGroup {
  key: string;
  items: PlacedIncident[];
  total: number;
  /** locul bulei: pinul, sau mijlocul zonei dacă măcar un incident are doar zona cunoscută */
  point: MapPoint;
  height: number;
  counts: Record<Level, number>;
  worst: Level;
  /** câte critice nu au pe nimeni: singurul lucru marcat cu roșu plin pe hartă */
  urgent: number;
}

interface Spot {
  key: string;
  items: PlacedIncident[];
  point: MapPoint;
  height: number;
}

function onScreen({ point: [x, y], height }: Spot, { zoom, polar, azimuth }: MapView): MapPoint {
  const [sin, cos] = [Math.sin(azimuth), Math.cos(azimuth)];
  const lift = height * markerScale(zoom) * Math.sin(polar);
  return [(x * cos - y * sin) * zoom, ((x * sin + y * cos) * Math.cos(polar) - lift) * zoom];
}

/**
 * Grupează incidentele care s-ar suprapune pe ecran. Cele fără pin stau împreună, la zona lor: nu primesc
 * locuri inventate, oricât mărești. Rezultatul depinde doar de date și de vedere, deci bulele nu sar.
 */
export function groupIncidents(placed: readonly PlacedIncident[], view: MapView, uncovered: (incident: Incident) => boolean = (incident) => isUncovered(incident)): IncidentGroup[] {
  const zones = new Map<string, Spot>();
  const pins: Spot[] = [];
  for (const item of placed) {
    if (item.exact) {
      pins.push({ key: item.incident.id, items: [item], point: item.point, height: 0 });
      continue;
    }
    const spot = zones.get(item.zone.id);
    if (spot) spot.items.push(item);
    else zones.set(item.zone.id, { key: `zona-${item.zone.id}`, items: [item], point: item.point, height: item.zone.height });
  }
  const byKey = (a: Spot, b: Spot) => (a.key < b.key ? -1 : 1);
  const spots = [...[...zones.values()].sort(byKey), ...pins.sort(byKey)];

  const groups: { spot: Spot; at: MapPoint; items: PlacedIncident[] }[] = [];
  for (const spot of spots) {
    const at = onScreen(spot, view);
    let nearest: (typeof groups)[number] | null = null;
    let best = BUBBLE_GAP;
    for (const group of groups) {
      const distance = Math.hypot(group.at[0] - at[0], group.at[1] - at[1]);
      if (distance < best) [nearest, best] = [group, distance];
    }
    if (nearest) nearest.items.push(...spot.items);
    else groups.push({ spot, at, items: [...spot.items] });
  }

  return groups.map(({ spot, items }) => {
    const counts = countLevels(items.map((item) => item.incident));
    return { key: spot.key, items, total: items.length, point: spot.point, height: spot.height, counts, worst: LEVELS.find((level) => counts[level] > 0)!, urgent: items.filter((item) => uncovered(item.incident)).length };
  });
}

/** Câți metri trebuie să aibă între ele incidentele ca mărirea să le despartă. Sub atât, ajută doar lista. */
const SEPARABLE = 0.6;

export function canSeparate({ items }: Pick<IncidentGroup, "items">) {
  const [first] = items;
  return items.some(({ point }) => Math.hypot(point[0] - first.point[0], point[1] - first.point[1]) > SEPARABLE);
}

/** „Food Court”, sau „Food Court și încă 2 zone”. */
export function groupPlace(items: readonly PlacedIncident[]) {
  const names = [...new Set(items.map((item) => item.zone.name))];
  if (names.length <= 1) return names[0] ?? "";
  return names.length === 2 ? `${names[0]} și ${names[1]}` : `${names[0]} și încă ${names.length - 1} zone`;
}

/** „1 incident”, „12 incidente”, „120 de incidente” */
export function incidentCount(count: number) {
  if (count === 1) return "1 incident";
  const rest = count % 100;
  return count === 0 || (rest > 0 && rest < 20) ? `${count} incidente` : `${count} de incidente`;
}
