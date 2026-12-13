import type { ReactNode } from "react";
import { surfaceClass } from "@/components/ui/surface";
import { formatLongDuration } from "../history-format";
import type { Avg, Comparison } from "./model";

export function Panel({ title, eyebrow, actions, children, className = "" }: { title: string; eyebrow?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`${surfaceClass("panel")} intel-panel relative overflow-hidden p-5 ${className}`}>
      <span aria-hidden className="pointer-events-none absolute inset-x-6 top-0 h-px bg-linear-to-r from-transparent via-accent/50 to-transparent" />
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          {eyebrow && <p className="text-[0.6875rem] font-semibold uppercase leading-snug tracking-[0.14em] text-accent/80">{eyebrow}</p>}
          <h3 className="font-sign text-2xl font-bold tracking-wide text-fg">{title}</h3>
        </div>
        {actions}
      </header>
      {children}
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="rounded-xl border border-dashed border-hairline px-4 py-6 text-center text-sm leading-relaxed text-fg-muted">
      {children}
    </p>
  );
}

export function duration(value: Avg | number | null) {
  const ms = typeof value === "number" || value === null ? value : value.ms;
  return ms === null ? "–" : formatLongDuration(ms);
}

type Tone = "neutral" | "critical" | "high" | "accent" | "done" | "ai";

const TONE: Record<Tone, string> = {
  neutral: "text-fg",
  critical: "text-critical [text-shadow:0_0_22px_rgb(255_79_110/0.35)]",
  high: "text-high [text-shadow:0_0_22px_rgb(255_176_74/0.3)]",
  accent: "text-accent [text-shadow:0_0_22px_rgb(57_230_255/0.35)]",
  done: "text-done [text-shadow:0_0_22px_rgb(61_252_163/0.3)]",
  ai: "text-ai-text [text-shadow:0_0_22px_rgb(155_107_255/0.35)]",
};

const EDGE: Record<Tone, string> = {
  neutral: "via-hairline-strong",
  critical: "via-critical",
  high: "via-high",
  accent: "via-accent",
  done: "via-done",
  ai: "via-ai",
};

/**
 * Card KPI: valoare, etichetă, indicator vizual, comparație cu ziua precedentă (doar dacă e validă)
 * și explicația metricii (tooltip la hover/focus + text pentru cititoare de ecran).
 */
export function KpiCard({
  label,
  value,
  detail,
  tone = "neutral",
  comparison,
  lowerIsBetter = false,
  format = (delta: number) => String(Math.abs(delta)),
  help,
}: {
  label: string;
  value: string;
  detail?: string;
  tone?: Tone;
  comparison?: Comparison;
  lowerIsBetter?: boolean;
  format?: (delta: number) => string;
  help: string;
}) {
  const delta = comparison?.delta ?? null;
  const better = delta === null || delta === 0 ? null : lowerIsBetter ? delta < 0 : delta > 0;
  return (
    <div
      tabIndex={0}
      className={`${surfaceClass("card")} group relative min-w-0 overflow-visible p-4 outline-none transition-[transform,box-shadow] duration-300 hover:-translate-y-0.5 hover:shadow-[0_0_0_1px_rgb(57_230_255/0.25),0_12px_30px_-12px_rgb(57_230_255/0.25)] focus-visible:shadow-[0_0_0_2px_var(--color-focus)]`}
    >
      <span aria-hidden className={`absolute inset-x-4 top-0 h-px bg-linear-to-r from-transparent to-transparent ${EDGE[tone]}`} />
      <p className="text-[0.6875rem] font-semibold uppercase leading-snug tracking-[0.14em] text-fg-muted">{label}</p>
      <p className={`mt-1.5 font-sign text-4xl font-bold leading-none tabular-nums ${TONE[tone]}`}>{value}</p>
      <p className="mt-2 min-h-4 text-xs leading-snug text-fg-subtle">
        {delta === null ? (
          (detail ?? "Fără comparație validă cu ziua precedentă")
        ) : delta === 0 ? (
          "La fel ca ziua precedentă"
        ) : (
          <span className={better ? "text-done" : "text-high"}>
            {delta > 0 ? "▲" : "▼"} {format(delta)} față de ziua precedentă
          </span>
        )}
      </p>
      <span className="sr-only">{help}</span>
      <span
        role="tooltip"
        className="pointer-events-none absolute left-3 right-3 top-full z-20 mt-2 rounded-lg border border-hairline-strong bg-glass-strong p-3 text-xs leading-relaxed text-fg-muted opacity-0 shadow-xl backdrop-blur-md transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100"
      >
        {help}
      </span>
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (value: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex flex-wrap gap-1 rounded-[var(--radius-control)] border border-hairline bg-white/[0.02] p-1">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="radio"
          aria-checked={value === option.id}
          onClick={() => onChange(option.id)}
          className={`rounded-[calc(var(--radius-control)-3px)] px-3 py-1.5 text-xs font-semibold transition-colors duration-200 ${
            value === option.id ? "bg-accent/15 text-accent-strong shadow-[inset_0_0_0_1px_rgb(57_230_255/0.45)]" : "text-fg-muted hover:text-fg"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
