import { MAP_SIZE } from "./mock-data";
import type { MapPosition } from "./types";

/** Scara reală a hărții: 1 unitate = 10 m, deci 100 × 66 unități = 1000 × 660 m. */
export const METERS_PER_UNIT = 10;

/** Leagă harta de GPS: punctul (x, y) de pe hartă se află la (lat, lon). */
export interface GpsAnchor extends MapPosition {
  lat: number;
  lon: number;
  /** direcția de pe busolă spre care arată partea de sus a hărții, în grade (0 = nord) */
  bearing: number;
}

const METERS_PER_DEGREE = 111_320;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

export function gpsToMap(lat: number, lon: number, anchor: GpsAnchor): MapPosition {
  const north = (lat - anchor.lat) * METERS_PER_DEGREE;
  const east = (lon - anchor.lon) * METERS_PER_DEGREE * Math.cos(radians(anchor.lat));
  const angle = radians(anchor.bearing);
  const right = east * Math.cos(angle) - north * Math.sin(angle);
  const up = east * Math.sin(angle) + north * Math.cos(angle);
  return { x: anchor.x + right / METERS_PER_UNIT, y: anchor.y - up / METERS_PER_UNIT };
}

export function isOnMap({ x, y }: MapPosition) {
  return x >= 0 && x <= MAP_SIZE.width && y >= 0 && y <= MAP_SIZE.depth;
}

/** Cea mai mare distanță „rotundă” (1, 2, 5, 10, 20, 50… m) care încape în `maxMeters`. */
export function roundDistance(maxMeters: number) {
  const power = 10 ** Math.floor(Math.log10(maxMeters));
  return ([5, 2, 1].find((step) => step * power <= maxMeters) ?? 1) * power;
}

/** „lat,lon,x,y,direcție”, din NEXT_PUBLIC_FESTIVAL_GPS. */
export function parseAnchor(text: string | undefined): GpsAnchor | null {
  const parts = text?.split(",").map((part) => (part.trim() ? Number(part) : NaN)) ?? [];
  if (parts.length !== 5 || !parts.every(Number.isFinite)) return null;
  const [lat, lon, x, y, bearing] = parts;
  return { lat, lon, x, y, bearing };
}
