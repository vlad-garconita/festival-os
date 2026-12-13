import { useId, useState } from "react";

// Grafice SVG fără dependențe, în stilul FESTIVAL OS: linii luminoase, grilă fină, valori la hover.
// Fiecare grafic are o descriere text (aria-label) și un tabel ascuns pentru cititoarele de ecran.

export const SERIES_COLORS = ["#39e6ff", "#9b6bff", "#3b82ff", "#3dfca3", "#ffb04a", "#ff7ad9", "#6fa8ff", "#ff4f6e", "#c3a8ff", "#8af1ff"];

export interface LineSeries {
  id: string;
  label: string;
  values: number[];
  color?: string;
}

function niceMax(value: number) {
  if (value <= 4) return Math.max(1, Math.ceil(value));
  const step = Math.pow(10, Math.floor(Math.log10(value)));
  const n = value / step;
  return (n <= 2 ? 2 : n <= 5 ? 5 : 10) * step;
}

export function LineChart({
  series,
  labels,
  height = 220,
  title,
  unit = "incidente",
}: {
  series: LineSeries[];
  labels: string[];
  height?: number;
  title: string;
  unit?: string;
}) {
  const gradient = useId();
  const [hover, setHover] = useState<number | null>(null);
  const width = 720;
  const pad = { top: 16, right: 16, bottom: 28, left: 34 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(1, ...series.flatMap((item) => item.values)));
  const x = (i: number) => pad.left + (labels.length <= 1 ? innerW / 2 : (i / (labels.length - 1)) * innerW);
  const y = (v: number) => pad.top + innerH - (v / max) * innerH;
  const ticks = [0, max / 2, max];

  return (
    <figure className="relative">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full overflow-visible"
        role="img"
        aria-label={`${title}: ${series.map((item) => `${item.label} ${item.values.reduce((a, b) => a + b, 0)} ${unit}`).join(", ")}`}
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          {series.map((item, index) => (
            <linearGradient key={item.id} id={`${gradient}-${index}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={item.color ?? SERIES_COLORS[index % SERIES_COLORS.length]} stopOpacity="0.28" />
              <stop offset="100%" stopColor={item.color ?? SERIES_COLORS[index % SERIES_COLORS.length]} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} stroke="var(--color-hairline)" strokeDasharray={tick === 0 ? undefined : "3 5"} />
            <text x={pad.left - 8} y={y(tick) + 4} textAnchor="end" className="fill-fg-subtle text-[12px] tabular-nums">
              {Number.isInteger(tick) ? tick : tick.toFixed(1)}
            </text>
          </g>
        ))}
        {labels.map((label, i) =>
          i % 3 === 0 ? (
            <text key={label + i} x={x(i)} y={height - 8} textAnchor="middle" className="fill-fg-subtle text-[12px] tabular-nums">
              {label}
            </text>
          ) : null,
        )}
        {series.map((item, index) => {
          const color = item.color ?? SERIES_COLORS[index % SERIES_COLORS.length];
          const points = item.values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
          return (
            <g key={item.id}>
              {series.length === 1 && (
                <polygon points={`${x(0)},${y(0)} ${points} ${x(item.values.length - 1)},${y(0)}`} fill={`url(#${gradient}-${index})`} />
              )}
              <polyline points={points} fill="none" stroke={color} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 6px ${color}88)` }} />
              {item.values.map((v, i) => (v > 0 ? <circle key={i} cx={x(i)} cy={y(v)} r={hover === i ? 4.5 : 2.5} fill={color} /> : null))}
            </g>
          );
        })}
        {labels.map((label, i) => (
          <rect
            key={`hit-${label}-${i}`}
            x={x(i) - innerW / labels.length / 2}
            y={pad.top}
            width={innerW / labels.length}
            height={innerH}
            fill="transparent"
            onMouseEnter={() => setHover(i)}
          />
        ))}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + innerH} stroke="var(--color-hairline-strong)" pointerEvents="none" />}
      </svg>
      {hover !== null && (
        <div
          className="pointer-events-none absolute top-2 z-10 min-w-36 rounded-lg border border-hairline-strong bg-glass-strong px-3 py-2 text-xs shadow-lg backdrop-blur-md"
          style={{ left: `clamp(0px, calc(${(x(hover) / width) * 100}% - 4.5rem), calc(100% - 9rem))` }}
        >
          <p className="font-semibold text-fg">{labels[hover]}</p>
          {series.map((item, index) => (
            <p key={item.id} className="mt-0.5 flex items-center justify-between gap-3 text-fg-muted">
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: item.color ?? SERIES_COLORS[index % SERIES_COLORS.length] }} />
                {item.label}
              </span>
              <span className="font-semibold tabular-nums text-fg">{item.values[hover]}</span>
            </p>
          ))}
        </div>
      )}
      {series.length > 1 && <Legend items={series.map((item, index) => ({ label: item.label, color: item.color ?? SERIES_COLORS[index % SERIES_COLORS.length] }))} />}
      <DataTable caption={title} head={["Ora", ...series.map((item) => item.label)]} rows={labels.map((label, i) => [label, ...series.map((item) => item.values[i])])} />
    </figure>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-fg-muted">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <span className="h-0.5 w-3.5 rounded-full" style={{ background: item.color, boxShadow: `0 0 6px ${item.color}` }} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

export interface BarRow {
  id: string;
  label: string;
  value: number | null;
  /** segmente colorate (ex. gravitate); suma lor = value */
  segments?: { label: string; value: number; color: string }[];
  /** textul afișat în loc de valoare (ex. „6 min”) */
  display?: string;
  note?: string;
  color?: string;
}

/** Bare orizontale, cu etichete lizibile oricât de lungi; `null` = nemăsurabil (fără bară falsă). */
export function BarChart({ rows, title, max: fixedMax }: { rows: BarRow[]; title: string; max?: number }) {
  const max = fixedMax ?? Math.max(1, ...rows.map((row) => row.value ?? 0));
  return (
    <figure>
      <ul className="space-y-2.5" aria-label={title}>
        {rows.map((row, index) => {
          const color = row.color ?? SERIES_COLORS[index % SERIES_COLORS.length];
          const width = row.value === null ? 0 : Math.max(row.value > 0 ? 2 : 0, (row.value / max) * 100);
          return (
            <li key={row.id} className="group grid grid-cols-[minmax(7rem,11rem)_1fr_auto] items-center gap-3 text-sm">
              <span className="truncate text-fg-muted transition-colors group-hover:text-fg" title={row.label}>
                {row.label}
              </span>
              <span className="relative h-2.5 overflow-hidden rounded-full bg-white/[0.04]">
                {row.segments ? (
                  <span className="absolute inset-y-0 left-0 flex" style={{ width: `${width}%` }}>
                    {row.segments
                      .filter((segment) => segment.value > 0)
                      .map((segment) => (
                        <span
                          key={segment.label}
                          title={`${segment.label}: ${segment.value}`}
                          className="h-full"
                          style={{ width: `${(segment.value / (row.value || 1)) * 100}%`, background: segment.color, boxShadow: `0 0 10px ${segment.color}66` }}
                        />
                      ))}
                  </span>
                ) : (
                  <span
                    className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500"
                    style={{ width: `${width}%`, background: `linear-gradient(90deg, ${color}55, ${color})`, boxShadow: `0 0 12px ${color}66` }}
                  />
                )}
              </span>
              <span className="min-w-14 text-right font-semibold tabular-nums text-fg">
                {row.value === null ? <span className="font-normal text-fg-subtle">nemăsurabil</span> : (row.display ?? row.value)}
                {row.note && <span className="block text-[12px] font-normal text-fg-subtle">{row.note}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

/** Coloane grupate: câte o grupă pe zi, câte o coloană pe serie (ex. departamente). */
export function ColumnChart({ groups, series, title }: { groups: string[]; series: LineSeries[]; title: string }) {
  const width = 720;
  const height = 220;
  const pad = { top: 14, right: 10, bottom: 28, left: 34 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(1, ...series.flatMap((item) => item.values)));
  const groupW = innerW / Math.max(1, groups.length);
  const barW = Math.min(26, (groupW * 0.7) / Math.max(1, series.length));
  return (
    <figure>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label={title}>
        {[0, max / 2, max].map((tick) => (
          <g key={tick}>
            <line x1={pad.left} x2={width - pad.right} y1={pad.top + innerH - (tick / max) * innerH} y2={pad.top + innerH - (tick / max) * innerH} stroke="var(--color-hairline)" strokeDasharray={tick ? "3 5" : undefined} />
            <text x={pad.left - 8} y={pad.top + innerH - (tick / max) * innerH + 4} textAnchor="end" className="fill-fg-subtle text-[12px] tabular-nums">
              {Number.isInteger(tick) ? tick : tick.toFixed(1)}
            </text>
          </g>
        ))}
        {groups.map((group, g) => {
          const start = pad.left + g * groupW + (groupW - barW * series.length) / 2;
          return (
            <g key={group}>
              {series.map((item, s) => {
                const value = item.values[g] ?? 0;
                const h = (value / max) * innerH;
                const color = item.color ?? SERIES_COLORS[s % SERIES_COLORS.length];
                return (
                  <rect key={item.id} x={start + s * barW} y={pad.top + innerH - h} width={barW - 3} height={h} rx="3" fill={color} opacity="0.9" style={{ filter: `drop-shadow(0 0 5px ${color}66)` }}>
                    <title>{`${group} · ${item.label}: ${value}`}</title>
                  </rect>
                );
              })}
              <text x={pad.left + g * groupW + groupW / 2} y={height - 8} textAnchor="middle" className="fill-fg-subtle text-[12px]">
                {group}
              </text>
            </g>
          );
        })}
      </svg>
      <Legend items={series.map((item, index) => ({ label: item.label, color: item.color ?? SERIES_COLORS[index % SERIES_COLORS.length] }))} />
      <DataTable caption={title} head={["Zi", ...series.map((item) => item.label)]} rows={groups.map((group, g) => [group, ...series.map((item) => item.values[g] ?? 0)])} />
    </figure>
  );
}

/** Inel de distribuție (ex. gravitate), cu totalul în centru. */
export function Donut({ parts, total, label }: { parts: { label: string; value: number; color: string }[]; total: number; label: string }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <svg viewBox="0 0 140 140" className="size-40 shrink-0" role="img" aria-label={`${label}: ${parts.map((part) => `${part.label} ${part.value}`).join(", ")}`}>
      <circle cx="70" cy="70" r={r} fill="none" stroke="rgb(255 255 255 / 0.05)" strokeWidth="14" />
      {total > 0 &&
        parts
          .filter((part) => part.value > 0)
          .map((part) => {
            const length = (part.value / total) * c;
            const dash = `${Math.max(0, length - 2)} ${c}`;
            const node = (
              <circle
                key={part.label}
                cx="70"
                cy="70"
                r={r}
                fill="none"
                stroke={part.color}
                strokeWidth="14"
                strokeDasharray={dash}
                strokeDashoffset={-offset}
                transform="rotate(-90 70 70)"
                style={{ filter: `drop-shadow(0 0 6px ${part.color}88)` }}
              >
                <title>{`${part.label}: ${part.value}`}</title>
              </circle>
            );
            offset += length;
            return node;
          })}
      <text x="70" y="68" textAnchor="middle" className="fill-fg font-sign text-[30px] font-bold">
        {total}
      </text>
      <text x="70" y="88" textAnchor="middle" className="fill-fg-subtle text-[12px] uppercase tracking-widest">
        incidente
      </text>
    </svg>
  );
}

export function Sparkline({ values, color = "#39e6ff", label }: { values: number[]; color?: string; label: string }) {
  const max = Math.max(1, ...values);
  const points = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * 100},${28 - (v / max) * 26}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="h-8 w-full" role="img" aria-label={label}>
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" style={{ filter: `drop-shadow(0 0 4px ${color}aa)` }} />
    </svg>
  );
}

function DataTable({ caption, head, rows }: { caption: string; head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="sr-only">
      <caption>{caption}</caption>
      <thead>
        <tr>
          {head.map((cell) => (
            <th key={cell} scope="col">
              {cell}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i}>
            {row.map((cell, j) => (
              <td key={j}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
