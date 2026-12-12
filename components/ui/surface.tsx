import type { ComponentProps } from "react";

export type SurfaceDepth = "panel" | "card";
export type SurfaceGlow = "accent" | "decision" | "critical";

const DEPTH: Record<SurfaceDepth, string> = {
  panel: "ds-glass",
  card: "ds-card",
};

const GLOW: Record<SurfaceGlow, string> = {
  accent: "ds-glow-accent",
  decision: "ds-glow-decision",
  critical: "ds-glow-critical",
};

/** Clasele unei suprafețe de sticlă, pentru elemente care trebuie să rămână `section`, `li` etc. */
export function surfaceClass(depth: SurfaceDepth = "panel", glow?: SurfaceGlow | null) {
  return glow ? `${DEPTH[depth]} ${GLOW[glow]}` : DEPTH[depth];
}

interface GlassPanelProps extends ComponentProps<"div"> {
  depth?: SurfaceDepth;
  glow?: SurfaceGlow | null;
}

export function GlassPanel({ depth = "panel", glow, className = "", ...props }: GlassPanelProps) {
  return <div className={`${surfaceClass(depth, glow)} ${className}`} {...props} />;
}
