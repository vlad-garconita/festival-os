export type StatusTone = "done" | "high" | "critical" | "accent" | "decision" | "low";

const TONE: Record<StatusTone, string> = {
  done: "text-done",
  high: "text-high",
  critical: "text-critical",
  accent: "text-accent",
  decision: "text-decision",
  low: "text-low",
};

/**
 * Punct de stare (decorativ: starea se spune și în text). `live` adaugă un puls scurt,
 * de 3 ori, nu continuu; „reduced motion” îl oprește.
 */
export function StatusDot({ tone, live = false, className = "" }: { tone: StatusTone; live?: boolean; className?: string }) {
  return (
    <span aria-hidden className={`relative inline-flex size-2 shrink-0 ${TONE[tone]} ${className}`}>
      {live && <span className="absolute inset-0 rounded-full bg-current animate-[ds-ping_1.4s_var(--ease-out-soft)_3]" />}
      <span className="relative size-2 rounded-full bg-current shadow-[0_0_10px_currentColor]" />
    </span>
  );
}
