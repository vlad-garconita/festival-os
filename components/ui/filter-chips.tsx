/**
 * Filtru de tip „chip” (Glass View): buton cu aria-pressed și un contor opțional.
 * Folosit de Command Center, Incidente și Istoric, ca filtrele să arate și să se comporte la fel.
 */
interface FilterChipProps {
  label: string;
  count?: number;
  active: boolean;
  onClick: () => void;
  /** evidențiază contorul în cyan (ex. decizii în așteptare) */
  highlight?: boolean;
}

export function FilterChip({ label, count, active, onClick, highlight = false }: FilterChipProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors duration-200 ${
        active
          ? "border-accent/55 bg-accent/12 text-accent-strong shadow-[0_0_16px_-6px_rgb(57_230_255/0.6)]"
          : "border-hairline-strong bg-white/[0.03] text-fg-muted hover:border-accent/40 hover:text-fg"
      }`}
    >
      {label}
      {count !== undefined && (
        <span className={`tabular-nums ${highlight ? "text-accent" : active ? "text-accent-strong" : "text-fg-subtle"}`}>
          {count}
        </span>
      )}
    </button>
  );
}
