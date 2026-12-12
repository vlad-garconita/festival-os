import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "accent" | "decision" | "critical" | "high" | "done" | "info";

const TONE: Record<BadgeTone, string> = {
  neutral: "border-hairline-strong bg-white/[0.04] text-fg-muted",
  accent: "border-accent/40 bg-accent/10 text-accent",
  decision: "border-decision/45 bg-decision/10 text-decision",
  critical: "border-critical/45 bg-critical/12 text-critical",
  high: "border-high/40 bg-high/10 text-high",
  done: "border-done/40 bg-done/10 text-done",
  info: "border-medium/40 bg-medium/12 text-medium",
};

export function Badge({ tone = "neutral", children, className = "" }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.6875rem] font-semibold uppercase leading-4 tracking-wider ${TONE[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
