import { Color } from "three";
import type { Severity } from "@/lib/types";
import type { MapTheme, ThemeKey } from "./theme";

// Paleta 3D, construită din culorile temei (theme.ts). Tonurile de mediu (nisip, mare,
// vegetație) sunt amestecuri ale acelorași variabile CSS, deci urmează tema automat.

type Base = Record<ThemeKey, Color>;

export interface MapPalette extends Base {
  sea: string;
  seaDeep: string;
  foam: string;
  sand: string;
  sandDune: string;
  soil: string;
  promenade: string;
  plaza: string;
  road: string;
  roadEdge: string;
  boardwalk: string;
  structure: string;
  structureLight: string;
  roof: string;
  canvas: string;
  metal: string;
  foliage: string;
  foliageDark: string;
  trunk: string;
  screen: string;
  restricted: string;
  css: MapTheme["css"];
}

const mix = (a: Color, b: Color, amount: number) => `#${a.clone().lerp(b, amount).getHexString()}`;

export function buildPalette(theme: MapTheme): MapPalette {
  const base = Object.fromEntries(
    (Object.keys(theme.colors) as ThemeKey[]).map((key) => [key, new Color(theme.colors[key])]),
  ) as Base;
  const { night, surface, raised, line, ink, muted, accent, secondary, done } = base;
  return {
    ...base,
    css: theme.css,
    sea: mix(night, secondary, 0.22),
    seaDeep: mix(night, secondary, 0.1),
    foam: mix(raised, ink, 0.45),
    sand: mix(raised, muted, 0.22),
    sandDune: mix(raised, muted, 0.3),
    soil: mix(night, raised, 0.55),
    promenade: mix(surface, raised, 0.55),
    plaza: mix(raised, line, 0.6),
    road: mix(raised, muted, 0.24),
    roadEdge: mix(line, muted, 0.3),
    boardwalk: mix(raised, muted, 0.42),
    structure: mix(raised, line, 0.5),
    structureLight: mix(raised, ink, 0.22),
    roof: mix(surface, ink, 0.14),
    canvas: mix(muted, ink, 0.55),
    metal: mix(line, muted, 0.45),
    foliage: mix(surface, done, 0.36),
    foliageDark: mix(night, done, 0.24),
    trunk: mix(raised, muted, 0.3),
    screen: mix(night, accent, 0.7),
    restricted: mix(surface, night, 0.4),
  };
}

export function severityColor(palette: MapPalette, severity: Severity | null | undefined): Color {
  if (severity === "critica") return palette.critical;
  if (severity === "ridicata") return palette.high;
  if (severity === "medie") return palette.medium;
  return palette.low;
}
