import type { ReactNode } from "react";

interface StatusIndicatorProps {
  color: string;
  label: string;
  live?: boolean;
  className?: string;
}

export function StatusIndicator({ color, label, live = false, className = "" }: StatusIndicatorProps) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span aria-hidden className={`status-dot ${live ? "status-dot--live" : ""}`} style={{ ["--dot" as string]: color }} />
      {label}
    </span>
  );
}

export function AnimatedBadge({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span
      className="pop-in inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-bold uppercase tracking-wider"
      style={{ color, background: `color-mix(in oklab, ${color} 14%, transparent)`, boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${color} 40%, transparent), 0 0 16px -6px ${color}` }}
    >
      {children}
    </span>
  );
}
