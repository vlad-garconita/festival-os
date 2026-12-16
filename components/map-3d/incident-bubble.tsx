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

const RADIUS = 18;

/** Mai multe incidente: numărul lor, inelul împărțit după gravitate și, în colț, câte sunt critice. */
function Ring({ group }: { group: IncidentGroup }) {
  const total = group.items.length;
  const share = (level: Level) => (group.counts[level] / total) * 100;
  const arcs = LEVELS.filter((level) => group.counts[level] > 0).map((level) => ({
    level,
    share: share(level),
    start: LEVELS.slice(0, LEVELS.indexOf(level)).reduce((sum, before) => sum + share(before), 0),
  }));
  const critical = group.counts.critica;
  return (
    <>
      <circle cx="22" cy="22" r="21.5" fill={DARK} />
      {arcs.map(({ level, share: part, start }) => (
        <circle
          key={level}
          cx="22"
          cy="22"
          r={RADIUS}
          fill="none"
          stroke={LEVEL_COLOR[level]}
          strokeWidth="5"
          pathLength="100"
          strokeDasharray={`${arcs.length > 1 ? Math.max(1, part - 2) : 100} 100`}
          strokeDashoffset={-start}
          transform="rotate(-90 22 22)"
        />
      ))}
      <text x="22" y="27" textAnchor="middle" fontSize={total > 99 ? 13 : 15} fontWeight="800" fill="var(--color-ink)">
        {total}
      </text>
      {critical > 0 && critical < total && (
        <g>
          <rect x={critical > 9 ? 27 : 30} y="-3" width={critical > 9 ? 20 : 15} height="15" rx="7.5" fill={LEVEL_COLOR.critica} stroke={DARK} strokeWidth="2" />
          <text x={critical > 9 ? 37 : 37.5} y="8.5" textAnchor="middle" fontSize="11" fontWeight="900" fill={DARK}>
            {critical}
          </text>
        </g>
      )}
    </>
  );
}

/** Mărimea în pixeli: crește puțin cu numărul, dar rămâne sub distanța minimă dintre bule. */
export function bubbleSize({ items }: IncidentGroup) {
  if (items.length === 1) return 26;
  return items.length < 10 ? 36 : items.length < 50 ? 41 : 46;
}

/** Desenul bulei, într-un pătrat de 44 × 44. Se pune într-un `<svg>`, pe harta 3D sau în planul 2D. */
export function BubbleArt({ group, selected }: { group: IncidentGroup; selected: boolean }) {
  return (
    <>
      {selected && <circle cx="22" cy="22" r={group.items.length === 1 ? 25 : 24.5} fill="none" stroke="var(--color-accent)" strokeWidth="3.5" />}
      {group.items.length === 1 ? (
        <svg width="44" height="44" viewBox="0 0 24 24" className="overflow-visible">
          <LevelMark level={group.worst} className="" />
        </svg>
      ) : (
        <Ring group={group} />
      )}
    </>
  );
}
