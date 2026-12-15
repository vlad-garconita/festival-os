import type { DepartmentId } from "@/lib/types";

// =====================================================================================
// Culorile hărții vin DOAR din variabilele CSS ale temei active, citite de pe elementul
// hărții: tokenurile comune din app/styles/tokens.css (accent cyan, fără auriu), cu
// suprascrierile locale ale paginii (ex. .field-app din field.css), fără cod separat.
// Fișierul nu importă three, ca să rămână în afara bundle-ului 3D încărcat dinamic.
// =====================================================================================

export const THEME_VARIABLES = {
  night: "--color-night",
  surface: "--color-surface",
  raised: "--color-raised",
  line: "--color-line",
  ink: "--color-ink",
  muted: "--color-muted",
  /** accentul design system-ului (cyan: acțiune, selecție, „live”) */
  accent: "--color-accent",
  accentStrong: "--color-accent-strong",
  /** albastrul de structură (tokens.css) */
  secondary: "--color-secondary",
  critical: "--color-critical",
  high: "--color-high",
  medium: "--color-medium",
  low: "--color-low",
  done: "--color-done",
  teamMedical: "--color-team-medical",
  teamSecurity: "--color-team-security",
  teamTechnical: "--color-team-technical",
  teamLogistics: "--color-team-logistics",
  teamCleaning: "--color-team-cleaning",
} as const;

export type ThemeKey = keyof typeof THEME_VARIABLES;

export interface MapTheme {
  /** culori opace „rgb(r, g, b)”, gata pentru WebGL */
  colors: Record<ThemeKey, string>;
  /** referințe `var(...)` pentru DOM (legendă, etichete) */
  css: Record<ThemeKey, string>;
}

/** Dacă o variabilă lipsește din temă, folosim una echivalentă (numele vechi), nu o culoare scrisă în cod. */
const FALLBACK: Partial<Record<ThemeKey, string>> = {
  accent: "--color-gold",
  accentStrong: "--color-gold-bright",
  secondary: "--color-medium",
};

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
  const raw = (name: string) => style.getPropertyValue(name).trim();

  const night = parse(raw(THEME_VARIABLES.night), context) ?? [4, 6, 13, 1];
  const colors = {} as Record<ThemeKey, string>;
  const css = {} as Record<ThemeKey, string>;
  for (const key of keys) {
    const fallback = FALLBACK[key];
    const parsed = parse(raw(THEME_VARIABLES[key]) || (fallback ? raw(fallback) : ""), context) ?? night;
    // culorile semitransparente (ex. --color-line = hairline) se amestecă peste fundal
    const [r, g, b] = [0, 1, 2].map((channel) => Math.round(night[channel] + (parsed[channel] - night[channel]) * parsed[3]));
    colors[key] = `rgb(${r}, ${g}, ${b})`;
    css[key] = `var(${THEME_VARIABLES[key]}${fallback ? `, var(${fallback})` : ""})`;
  }
  return { colors, css };
}

/** Culoarea departamentului: insigna echipei, traseul și punctul de sosire. Pictogramele sunt în `team-icons.tsx`. */
export const DEPARTMENT_COLOR_KEY: Record<DepartmentId, ThemeKey> = {
  securitate: "teamSecurity",
  medical: "teamMedical",
  tehnic: "teamTechnical",
  logistica: "teamLogistics",
  curatenie: "teamCleaning",
};
