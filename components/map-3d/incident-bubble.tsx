import { SEVERITY_COLOR, SEVERITY_LABEL } from "@/lib/labels";
import { LEVELS, type IncidentGroup, type Level } from "./groups";

export const LEVEL_COLOR: Record<Level, string> = { ...SEVERITY_COLOR, neanalizat: "var(--color-ink)" };
export const LEVEL_LABEL: Record<Level, string> = { ...SEVERITY_LABEL, neanalizat: "Neanalizat" };

const DARK = "var(--color-night)";

/** Semnul unui singur incident. Nu se bazează doar pe culoare: critic = „!”, neanalizat = „?” pe contur punctat. */
export function LevelMark({ level, className = "size-3.5" }: { level: Level; className?: string }) {
  const unknown = level === "neanalizat";
  const sign = level === "critica" ? "!" : unknown ? "?" : null;
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={`${className} shrink-0 overflow-visible`}>
      <path
        d="M12 1.5 22.5 12 12 22.5 1.5 12Z"
        fill={unknown ? DARK : LEVEL_COLOR[level]}
        stroke={unknown ? LEVEL_COLOR[level] : DARK}
        strokeWidth={2}
        strokeDasharray={unknown ? "3 2" : undefined}
        strokeLinejoin="round"
      />
      {sign && (
        <text x="12" y="17" textAnchor="middle" fontSize="14" fontWeight="900" fill={unknown ? LEVEL_COLOR[level] : DARK}>
          {sign}
        </text>
      )}
    </svg>
  );
}

/** Ce trebuie ca să desenezi o bulă; și legenda folosește același desen. */
export type BubbleCounts = Pick<IncidentGroup, "counts" | "worst" | "urgent"> & { total: number };

const RADIUS = 18;

/**
 * Mai multe incidente: numărul lor și inelul împărțit după gravitate. Plină cu roșu = are critice fără echipă,
 * iar în colț câte. Cele cu doar medii și scăzute au inelul subțire, ca să nu ceară atenție.
 */
function Ring({ group }: { group: BubbleCounts }) {
  const { total } = group;
  const share = (level: Level) => (group.counts[level] / total) * 100;
  const arcs = LEVELS.filter((level) => group.counts[level] > 0).map((level) => ({
    level,
    share: share(level),
    start: LEVELS.slice(0, LEVELS.indexOf(level)).reduce((sum, before) => sum + share(before), 0),
  }));
  const { urgent } = group;
  const calm = group.worst === "medie" || group.worst === "scazuta";
  return (
    <>
      <circle cx="22" cy="22" r="21.5" fill={DARK} />
      {urgent > 0 && <circle cx="22" cy="22" r="14.5" fill={LEVEL_COLOR.critica} />}
      {arcs.map(({ level, share: part, start }) => (
        <circle
          key={level}
          cx="22"
          cy="22"
          r={RADIUS}
          fill="none"
          stroke={LEVEL_COLOR[level]}
          strokeWidth={calm ? 2.5 : 5}
          pathLength="100"
          strokeDasharray={`${arcs.length > 1 ? Math.max(1, part - 2) : 100} 100`}
          strokeDashoffset={-start}
          transform="rotate(-90 22 22)"
        />
      ))}
      <text x="22" y="27" textAnchor="middle" fontSize={total > 99 ? 13 : 15} fontWeight="800" fill={urgent > 0 ? DARK : "var(--color-ink)"}>
        {total}
      </text>
      {urgent > 0 && urgent < total && (
        <g>
          <rect x="28" y="-4" width={urgent > 9 ? 26 : 20} height="16" rx="8" fill={DARK} stroke={LEVEL_COLOR.critica} strokeWidth="2" />
          <text x={urgent > 9 ? 41 : 38} y="8" textAnchor="middle" fontSize="11" fontWeight="900" fill={LEVEL_COLOR.critica}>
            {`!${urgent}`}
          </text>
        </g>
      )}
    </>
  );
}

/** Mărimea în pixeli: crește puțin cu numărul, dar rămâne sub distanța minimă dintre bule. */
export function bubbleSize({ items, urgent }: IncidentGroup) {
  if (items.length === 1) return 26;
  return items.length < 10 && urgent === 0 ? 36 : items.length < 50 ? 41 : 46;
}

/** Desenul bulei, într-un pătrat de 44 × 44. Se pune într-un `<svg>`, pe harta 3D sau în planul 2D. */
export function BubbleArt({ group, selected }: { group: BubbleCounts; selected: boolean }) {
  return (
    <>
      {selected && <circle cx="22" cy="22" r={group.total === 1 ? 25 : 24.5} fill="none" stroke="var(--color-accent)" strokeWidth="3.5" />}
      {group.total === 1 ? (
        <svg width="44" height="44" viewBox="0 0 24 24" className="overflow-visible">
          <LevelMark level={group.worst} className="" />
        </svg>
      ) : (
        <Ring group={group} />
      )}
    </>
  );
}
