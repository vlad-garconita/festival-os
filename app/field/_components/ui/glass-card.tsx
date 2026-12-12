import type { ComponentProps } from "react";

type Depth = "panel" | "card" | "float";

const DEPTH: Record<Depth, string> = {
  panel: "glass-panel glass-sheen",
  card: "glass-card",
  float: "glass-float",
};

interface GlassCardProps extends ComponentProps<"div"> {
  depth?: Depth;
  lift?: boolean;
  glow?: string;
}

// Suprafață de sticlă. `glow` = o culoare de accent (de ex. severitatea) pe marginea din stânga.
export function GlassCard({ depth = "card", lift = false, glow, className = "", style, ...props }: GlassCardProps) {
  return (
    <div
      className={`${DEPTH[depth]} ${lift ? "lift" : ""} ${className}`}
      style={
        glow
          ? { ...style, boxShadow: `inset 3px 0 0 ${glow}, -8px 0 24px -16px ${glow}, 0 18px 40px -24px rgb(0 0 0 / 0.85)` }
          : style
      }
      {...props}
    />
  );
}
