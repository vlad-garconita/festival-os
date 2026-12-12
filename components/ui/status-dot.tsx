export type StatusTone = "accent" | "secondary" | "ai" | "critical" | "high" | "medium" | "low" | "done";

const TONE: Record<StatusTone, string> = {
  accent: "text-accent",
  secondary: "text-secondary",
  ai: "text-ai",
  critical: "text-critical",
  high: "text-high",
  medium: "text-medium",
  low: "text-low",
  done: "text-done",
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
