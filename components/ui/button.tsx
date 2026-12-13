"use client";

import type { ComponentProps } from "react";
import { useMagnetic } from "./use-magnetic";

/**
 * Butonul comun al aplicației.
 * - primary: acțiuni principale (cyan) · decision: decizii ale managerului (cyan, cel mai puternic)
 * - secondary, ghost, danger: acțiuni secundare
 * - action, done: variantele vechi, păstrate identic pentru Field App până la redesignul lui
 */
type GlassVariant = "primary" | "decision" | "secondary" | "ghost" | "danger";
type LegacyVariant = "action" | "done";
export type ButtonVariant = GlassVariant | LegacyVariant;
export type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends Omit<ComponentProps<"button">, "ref"> {
  variant: ButtonVariant;
  size?: ButtonSize;
  /** ocupă toată lățimea */
  block?: boolean;
  /** arată un indicator de încărcare și dezactivează butonul */
  loading?: boolean;
  /** efect magnetic pe desktop; implicit pornit pentru primary și decision */
  magnetic?: boolean;
}

const LEGACY_BASE = "w-full rounded px-4 py-3.5 font-semibold disabled:opacity-50";
const LEGACY: Record<LegacyVariant, string> = {
  action: "bg-ink text-night hover:bg-white",
  done: "bg-done text-night",
};

const BASE =
  "group/btn relative isolate inline-flex select-none items-center justify-center overflow-hidden rounded-[var(--radius-control)] font-semibold tracking-[0.01em] " +
  "transition-[background-color,border-color,box-shadow,color,transform] duration-200 ease-[var(--ease-out-soft)] active:scale-[0.985] " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
  "disabled:cursor-not-allowed disabled:bg-none disabled:bg-raised disabled:text-fg-muted disabled:shadow-none disabled:active:scale-100";

const SIZE: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs",
  md: "h-[var(--ds-control-h,2.75rem)] px-4 text-sm",
  lg: "h-[var(--ds-control-h-lg,3.25rem)] px-6 text-base",
};

const VARIANT: Record<GlassVariant, string> = {
  primary:
    "bg-accent text-accent-ink shadow-[inset_0_1px_0_rgb(255_255_255/0.45),0_0_0_1px_rgb(57_230_255/0.5),0_10px_26px_-14px_rgb(57_230_255/0.7)] " +
    "hover:bg-accent-strong hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.55),0_0_0_1px_rgb(138_241_255/0.75),0_14px_32px_-14px_rgb(57_230_255/0.85)]",
  // Decizia managerului: tot cyan, dar cel mai puternic buton de pe ecran (degrade, contur și umbră mai ample).
  decision:
    "bg-[linear-gradient(180deg,var(--color-accent-strong),var(--color-accent))] text-accent-ink " +
    "shadow-[inset_0_1px_0_rgb(255_255_255/0.6),0_0_0_1px_rgb(138_241_255/0.7),0_14px_34px_-14px_rgb(57_230_255/0.85)] " +
    "hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.7),0_0_0_1px_rgb(138_241_255/0.95),0_18px_42px_-14px_rgb(57_230_255/1)]",
  secondary:
    "border border-hairline-strong bg-white/[0.06] text-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] " +
    "hover:border-accent/55 hover:bg-accent/10 hover:text-accent-strong",
  ghost: "text-fg-muted hover:bg-white/[0.06] hover:text-fg",
  danger: "border border-critical/50 bg-critical/10 text-critical hover:border-critical/80 hover:bg-critical/20",
};

const HAS_SHEEN: Record<GlassVariant, boolean> = {
  primary: true,
  decision: true,
  secondary: true,
  ghost: false,
  danger: false,
};

function isLegacy(variant: ButtonVariant): variant is LegacyVariant {
  return variant === "action" || variant === "done";
}

export function Button({
  variant,
  size = "md",
  block = false,
  loading = false,
  magnetic,
  type = "button",
  className = "",
  disabled,
  children,
  ...props
}: ButtonProps) {
  const legacy = isLegacy(variant);
  const inactive = Boolean(disabled) || loading;
  const wantsMagnetic = !legacy && (magnetic ?? (variant === "primary" || variant === "decision"));
  const ref = useMagnetic<HTMLButtonElement>(wantsMagnetic && !inactive);

  if (legacy) {
    return (
      <button type={type} className={`${LEGACY_BASE} ${LEGACY[variant]} ${className}`} disabled={disabled} {...props}>
        {children}
      </button>
    );
  }

  return (
    <button
      ref={ref}
      type={type}
      disabled={inactive}
      aria-busy={loading || undefined}
      className={`${BASE} ${SIZE[size]} ${VARIANT[variant]} ${block ? "w-full" : ""} ${className}`}
      {...props}
    >
      {HAS_SHEEN[variant] && <span aria-hidden className="ds-btn-sheen group-hover/btn:opacity-100" />}
      <span className="ds-btn-content">
        {loading && (
          <span aria-hidden className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent" />
        )}
        {children}
      </span>
    </button>
  );
}
