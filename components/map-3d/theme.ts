import type { DepartmentId } from "@/lib/types";

// =====================================================================================
// Culorile hărții vin DOAR din variabilele CSS ale temei active, citite de pe elementul
// hărții. Command Center (globals.css) dă aspectul auriu, Field App (.field-app din
// field.css) aspectul cyan: aceleași variabile, alt look, fără cod separat.
// Fișierul nu importă three, ca să rămână în afara bundle-ului 3D încărcat dinamic.
// =====================================================================================

export const THEME_VARIABLES = {
  night: "--color-night",
  surface: "--color-surface",
  raised: "--color-raised",
  line: "--color-line",
  ink: "--color-ink",
  muted: "--color-muted",
  gold: "--color-gold",
  goldBright: "--color-gold-bright",
  critical: "--color-critical",
  high: "--color-high",
  medium: "--color-medium",
  low: "--color-low",
  done: "--color-done",
  cyan: "--cyan",
  violet: "--violet",
} as const;

export type ThemeKey = keyof typeof THEME_VARIABLES;

export interface MapTheme {
  /** culori opace „rgb(r, g, b)”, gata pentru WebGL */
  colors: Record<ThemeKey, string>;
  /** referințe `var(...)` pentru DOM (legendă, etichete) */
  css: Record<ThemeKey, string>;
}

/** Dacă o variabilă lipsește din temă, folosim alta din aceeași temă, nu o culoare scrisă în cod. */
const FALLBACK: Partial<Record<ThemeKey, ThemeKey>> = { cyan: "medium", violet: "medium" };

type Rgba = [number, number, number, number];

function parse(value: string, context: CanvasRenderingContext2D | null): Rgba | null {
  if (!value || !context) return null;
  context.fillStyle = "#000000";
  context.fillStyle = value;
  const normalized = String(context.fillStyle);
  if (normalized.startsWith("#")) {
    const hex = Number.parseInt(normalized.slice(1, 7), 16);
    return [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255, 1];
  }
  const match = normalized.match(/rgba?\(([^)]+)\)/);
  if (!match) return null;
  const [r, g, b, a = "1"] = match[1].split(",").map((part) => part.trim());
  return [Number(r), Number(g), Number(b), Number(a)];
}

export function readTheme(element: HTMLElement): MapTheme {
  const style = getComputedStyle(element);
  const context = document.createElement("canvas").getContext("2d");
  const keys = Object.keys(THEME_VARIABLES) as ThemeKey[];
  const raw = (key: ThemeKey) => style.getPropertyValue(THEME_VARIABLES[key]).trim();

  const night = parse(raw("night"), context) ?? [14, 19, 32, 1];
  const colors = {} as Record<ThemeKey, string>;
  const css = {} as Record<ThemeKey, string>;
  for (const key of keys) {
    const fallbackKey = FALLBACK[key];
    const parsed = parse(raw(key) || (fallbackKey ? raw(fallbackKey) : ""), context) ?? night;
    // culorile semitransparente (ex. --color-line din Field App) se amestecă peste fundal
    const [r, g, b] = [0, 1, 2].map((channel) => Math.round(night[channel] + (parsed[channel] - night[channel]) * parsed[3]));
    colors[key] = `rgb(${r}, ${g}, ${b})`;
    css[key] = `var(${THEME_VARIABLES[key]}${fallbackKey ? `, var(${THEME_VARIABLES[fallbackKey]})` : ""})`;
  }
  return { colors, css };
}

/** Culoarea departamentului pentru marcajele echipelor (diferențiate de incidente și prin formă). */
export const DEPARTMENT_COLOR_KEY: Record<DepartmentId, ThemeKey> = {
  securitate: "violet",
  medical: "done",
  tehnic: "gold",
  logistica: "cyan",
  curatenie: "muted",
};
