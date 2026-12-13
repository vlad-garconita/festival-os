import { useMemo, useState } from "react";
import { StatusDot } from "@/components/ui/status-dot";
import { FestivalMap } from "@/components/map-3d/festival-map";
import { RISK_HEAT_LEVELS, riskHeatSource } from "./risk-heat";
import { DEPARTMENTS, ZONES } from "@/lib/mock-data";
import { HISTORY_LABEL, SEVERITY_COLOR, SEVERITY_LABEL, departmentName, teamName, zoneName } from "@/lib/labels";
import type { Severity } from "@/lib/types";
import { CATEGORY_LABEL, KIND_TONE, TIMELINE_GROUPS, categoryLabel, formatClock, itemDetails, itemTitle, shortId } from "../history-format";
import { SEVERITY_ORDER } from "../history-model";
import { BarChart, ColumnChart, Donut, LineChart, SERIES_COLORS, Sparkline, type BarRow } from "./charts";
import { RISK_LABEL } from "./export";
import {
  RISK_WEIGHTS,
  departmentTrend,
  festivalTimeline,
  hourLabel,
  hourlySeries,
  type AuditReport,
  type IntelFilters,
  type RiskLevel,
  type SeriesMode,
  type ZoneRisk,
} from "./model";
import type { HistoryRecord, DayKey } from "../history-model";
import { Empty, KpiCard, Panel, Segmented, duration } from "./ui";
import { formatDayShort } from "../history-format";

const HOURS = Array.from({ length: 24 }, (_, i) => hourLabel(i));
const SEVERITY_SERIES_LABELS: Record<string, string> = { ...SEVERITY_LABEL, none: "Neanalizat" };
const CATEGORY_SERIES_LABELS: Record<string, string> = { ...CATEGORY_LABEL, none: "Neclasificat" };
const minutesDelta = (ms: number) => duration(Math.abs(ms));

// ---------------------------------------------------------------------------
// Overview
// ---------------------------------------------------------------------------

export function OverviewSection({ report }: { report: AuditReport }) {
  const o = report.overview;
  const c = report.comparison;
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      <KpiCard label="Total incidente" value={String(o.total)} comparison={c.total} lowerIsBetter tone="accent" help="Toate incidentele raportate în ziua operațională și în filtrele alese, indiferent de status." />
      <KpiCard label="Incidente critice" value={String(o.critical)} comparison={c.critical} lowerIsBetter tone={o.critical ? "critical" : "neutral"} help="Incidente cu severitate critică stabilită la analiză (AI sau manager)." />
      <KpiCard label="Gravitate ridicată" value={String(o.high)} comparison={c.high} lowerIsBetter tone={o.high ? "high" : "neutral"} help="Incidente cu severitate ridicată stabilită la analiză." />
      <KpiCard label="Rezolvate" value={String(o.resolved)} comparison={c.resolved} tone="done" detail={o.total ? `${Math.round((o.resolved / o.total) * 100)}% din total` : undefined} help="Incidente cu status final „rezolvat”." />
      <KpiCard label="Încă deschise" value={String(o.open)} comparison={c.open} lowerIsBetter help="Incidente care nu au ajuns la „rezolvat”: raportate, analizate, aprobate sau în lucru." />
      <KpiCard
        label="Timp mediu de răspuns"
        value={duration(o.response)}
        comparison={c.response}
        lowerIsBetter
        format={minutesDelta}
        detail={`măsurat la ${o.response.n} ${o.response.n === 1 ? "incident" : "incidente"}`}
        help="De la raportare până la începerea intervenției (status „în lucru”). Incidentele fără intervenție începută nu intră în medie."
      />
      <KpiCard
        label="Timp mediu de rezolvare"
        value={duration(o.resolution)}
        comparison={c.resolution}
        lowerIsBetter
        format={minutesDelta}
        detail={`măsurat la ${o.resolution.n} ${o.resolution.n === 1 ? "incident" : "incidente"}`}
        help="De la raportare până la status „rezolvat”. Doar incidentele rezolvate intră în medie."
      />
      <KpiCard label="Intervenții echipe" value={String(o.interventions)} comparison={c.interventions} tone="ai" help="Echipe care au lucrat efectiv la incidente: echipa alocată, după începerea intervenției, plus întăririle care au preluat." />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Incident analytics
// ---------------------------------------------------------------------------

const SERIES_MODES: { id: SeriesMode; label: string }[] = [
  { id: "total", label: "Pe oră" },
  { id: "category", label: "Categorii" },
  { id: "severity", label: "Gravitate" },
  { id: "critical", label: "Critice" },
];

export function AnalyticsSection({ report, onOpenIncident }: { report: AuditReport; onOpenIncident: (id: string) => void }) {
  const [mode, setMode] = useState<SeriesMode>("total");
  const [distribution, setDistribution] = useState<"category" | "department">("category");
  const labels = mode === "severity" || mode === "critical" ? SEVERITY_SERIES_LABELS : CATEGORY_SERIES_LABELS;
  const series = useMemo(
    () =>
      hourlySeries(report.records, mode, labels).map((item) => ({
        ...item,
        color: mode === "severity" || mode === "critical" ? SEVERITY_COLOR[item.id as Severity] : undefined,
      })),
    [report.records, mode, labels],
  );
  const from = report.filters.fromHour;
  const to = report.filters.toHour;
  const visibleLabels = HOURS.slice(from, to);
  const visibleSeries = series.map((item) => ({ ...item, values: item.values.slice(from, to) }));

  const rows: BarRow[] = (distribution === "category" ? report.categories : report.departments).map((row) => ({
    id: row.id,
    label: distribution === "category" ? categoryLabel(row.id === "none" ? null : (row.id as never)) : row.id === "none" ? "Neanalizat" : departmentName(row.id as never),
    value: row.count,
    segments: [...SEVERITY_ORDER.map((severity) => ({ label: SEVERITY_LABEL[severity], value: row.severity[severity], color: SEVERITY_COLOR[severity] })), { label: "Neanalizat", value: row.severity.none, color: "#4b5872" }],
  }));

  const s = report.severity;
  const severityParts = [...SEVERITY_ORDER.map((severity) => ({ label: SEVERITY_LABEL[severity], value: s[severity], color: SEVERITY_COLOR[severity] })), { label: "Neanalizat", value: s.none, color: "#4b5872" }];
  const risky = s.critica + s.ridicata;

  if (report.records.length === 0) return <Empty>Nu există incidente în ziua și filtrele alese. Graficele apar când există date.</Empty>;

  return (
    <div className="space-y-4">
      <Panel eyebrow="A · Incident evolution" title="Evoluția incidentelor" actions={<Segmented label="Mod grafic" value={mode} options={SERIES_MODES} onChange={setMode} />}>
        {visibleSeries.length === 0 || visibleSeries.every((item) => item.values.every((v) => v === 0)) ? (
          <Empty>Niciun incident {mode === "critical" ? "critic " : ""}în intervalul orar ales.</Empty>
        ) : (
          <LineChart title="Incidente pe oră" labels={visibleLabels} series={visibleSeries} />
        )}
        <p className="mt-2 text-xs text-fg-subtle">Intervalul se alege din filtrul „Interval orar”. Ora = ora raportării, în ziua operațională ({HOURS[0]} → {HOURS[0]}).</p>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel
          eyebrow="B · Incident distribution"
          title="Distribuția incidentelor"
          actions={
            <Segmented
              label="Grupare"
              value={distribution}
              options={[
                { id: "category", label: "Categorii" },
                { id: "department", label: "Departamente" },
              ]}
              onChange={setDistribution}
            />
          }
        >
          <BarChart title="Incidente pe categorii" rows={rows} />
          <p className="mt-3 text-xs leading-relaxed text-fg-subtle">
            {distribution === "category"
              ? "Categoriile alese de raportor în aplicație (taxonomia FESTIVAL OS). „Neclasificat” = raport fără categorie."
              : "Departamentul stabilit la analiză (AI sau manager)."}{" "}
            Culorile arată gravitatea.
          </p>
        </Panel>

        <Panel eyebrow="C · Severity analysis" title="Gravitate">
          <div className="flex flex-wrap items-center gap-5">
            <Donut parts={severityParts} total={report.records.length} label="Distribuția gravității" />
            <ul className="min-w-40 flex-1 space-y-2 text-sm">
              {severityParts
                .filter((part) => part.value > 0 || part.label !== "Neanalizat")
                .map((part) => (
                  <li key={part.label} className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-fg-muted">
                      <span className="size-2.5 rounded-full" style={{ background: part.color, boxShadow: `0 0 8px ${part.color}` }} />
                      {part.label}
                    </span>
                    <span className="font-semibold tabular-nums text-fg">{part.value}</span>
                  </li>
                ))}
            </ul>
          </div>
          <p className={`mt-4 rounded-lg border px-3 py-2 text-sm ${risky ? "border-critical/40 bg-critical/10 text-fg" : "border-hairline text-fg-muted"}`}>
            {risky ? `${risky} ${risky === 1 ? "incident" : "incidente"} cu risc ridicat (critic sau ridicat), ${Math.round((risky / report.records.length) * 100)}% din total.` : "Niciun incident critic sau ridicat în selecție."}
          </p>
        </Panel>
      </div>

      <Panel eyebrow="D · Incident history" title="Istoricul incidentelor din selecție">
        <IncidentTable records={report.records} onOpenIncident={onOpenIncident} />
      </Panel>
    </div>
  );
}

function IncidentTable({ records, onOpenIncident }: { records: HistoryRecord[]; onOpenIncident: (id: string) => void }) {
  return (
    <div className="-mx-2 overflow-x-auto">
      <table className="w-full min-w-[60rem] border-separate border-spacing-0 text-left text-sm">
        <thead>
          <tr className="text-[12px] uppercase tracking-[0.12em] text-fg-muted">
            {["ID", "Raportat", "Categorie", "Gravitate", "Zonă", "Echipa", "Prima intervenție", "Rezolvat", "Status"].map((head) => (
              <th key={head} scope="col" className="border-b border-hairline px-2 py-2 font-semibold">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {records.map((record) => (
            <tr key={record.incident.id} className="transition-colors hover:bg-accent/[0.04]">
              <td className="border-b border-hairline/60 px-2 py-2">
                <button type="button" onClick={() => onOpenIncident(record.incident.id)} className="font-mono text-xs text-accent underline-offset-4 hover:underline" title="Deschide cronologia completă în Registru">
                  {shortId(record.incident.id)}
                </button>
              </td>
              <td className="border-b border-hairline/60 px-2 py-2 tabular-nums text-fg-muted">{formatClock(record.reportedAt, false)}</td>
              <td className="border-b border-hairline/60 px-2 py-2">{categoryLabel(record.category.id)}</td>
              <td className="border-b border-hairline/60 px-2 py-2">
                {record.severity ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="size-2 rounded-full" style={{ background: SEVERITY_COLOR[record.severity] }} />
                    {SEVERITY_LABEL[record.severity]}
                  </span>
                ) : (
                  <span className="text-fg-subtle">Neanalizat</span>
                )}
              </td>
              <td className="border-b border-hairline/60 px-2 py-2">{zoneName(record.incident.zoneId)}</td>
              <td className="border-b border-hairline/60 px-2 py-2 text-fg-muted">{record.incident.teamId ? teamName(record.incident.teamId) : "—"}</td>
              <td className="border-b border-hairline/60 px-2 py-2 tabular-nums text-fg-muted">{formatClock(record.startedAt, false)}</td>
              <td className="border-b border-hairline/60 px-2 py-2 tabular-nums text-fg-muted">{formatClock(record.resolvedAt, false)}</td>
              <td className="border-b border-hairline/60 px-2 py-2">{HISTORY_LABEL[record.incident.status]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 px-2 text-xs text-fg-subtle">Apasă pe ID pentru cronologia completă a incidentului (evenimente și acțiuni), în Registru.</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Team performance
// ---------------------------------------------------------------------------

export function TeamsSection({ report, allRecords, days }: { report: AuditReport; allRecords: HistoryRecord[]; days: DayKey[] }) {
  const active = report.teams.filter((team) => team.pinged + team.handled + team.interventions > 0);
  const deptColor = (id: string) => SERIES_COLORS[DEPARTMENTS.findIndex((department) => department.id === id) % SERIES_COLORS.length];
  const trend = useMemo(() => departmentTrend(allRecords, days), [allRecords, days]);

  if (report.records.length === 0) return <Empty>Nu există incidente în selecție, deci nici intervenții de analizat.</Empty>;

  const responseRows: BarRow[] = report.departmentPerformance
    .filter((row) => row.response.n > 0 || row.handled > 0)
    .map((row) => ({ id: row.departmentId, label: departmentName(row.departmentId), value: row.response.ms, display: duration(row.response), note: `${row.response.n} măsurători`, color: deptColor(row.departmentId) }));
  const interventionRows: BarRow[] = report.departmentPerformance
    .filter((row) => row.interventions > 0)
    .map((row) => ({ id: row.departmentId, label: departmentName(row.departmentId), value: row.interventions, color: deptColor(row.departmentId) }));
  const resolvedRows: BarRow[] = active
    .filter((team) => team.handled > 0)
    .map((team) => ({ id: team.teamId, label: teamName(team.teamId), value: team.resolved, note: `din ${team.handled} alocate`, color: deptColor(team.departmentId) }));

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel eyebrow="Răspuns" title="Timp mediu de răspuns">
          {responseRows.length ? <BarChart title="Timp mediu de răspuns pe departament" rows={responseRows} /> : <Empty>Nicio intervenție începută: răspunsul nu se poate măsura.</Empty>}
        </Panel>
        <Panel eyebrow="Volum" title="Intervenții pe departament">
          {interventionRows.length ? <BarChart title="Intervenții pe departament" rows={interventionRows} /> : <Empty>Nicio intervenție înregistrată.</Empty>}
        </Panel>
        <Panel eyebrow="Rezultat" title="Rezolvate pe echipă">
          {resolvedRows.length ? <BarChart title="Incidente rezolvate pe echipă" rows={resolvedRows} /> : <Empty>Nicio echipă nu are incidente alocate.</Empty>}
        </Panel>
      </div>

      <Panel eyebrow="Între zile" title="Evoluția intervențiilor pe departamente">
        {trend.days.length < 2 ? (
          <Empty>Evoluția între zile apare de la a doua zi operațională cu date.</Empty>
        ) : (
          <ColumnChart
            title="Intervenții pe departament, pe zile"
            groups={trend.days.map((day) => formatDayShort(day))}
            series={trend.rows.map((row) => ({ id: row.id, label: departmentName(row.id), values: row.values, color: deptColor(row.id) }))}
          />
        )}
      </Panel>

      <Panel eyebrow="Team performance analytics" title="Echipele, în detaliu">
        {active.length === 0 ? (
          <Empty>Nicio echipă nu a fost notificată sau alocată în selecție.</Empty>
        ) : (
          <div className="-mx-2 overflow-x-auto">
            <table className="w-full min-w-[64rem] border-separate border-spacing-0 text-left text-sm">
              <thead>
                <tr className="text-[12px] uppercase tracking-[0.12em] text-fg-muted">
                  {["Echipa", "Notificată", "Intervenții", "Alocate", "Critice/ridicate", "Sosire medie", "Rezolvare medie", "Întăriri cerute", "Refuzuri", "Fără răspuns", "Finalizare"].map((head) => (
                    <th key={head} scope="col" className="border-b border-hairline px-2 py-2 font-semibold">
                      {head}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {active.map((team) => (
                  <tr key={team.teamId} className="transition-colors hover:bg-accent/[0.04]">
                    <td className="border-b border-hairline/60 px-2 py-2">
                      <span className="font-semibold text-fg">{teamName(team.teamId)}</span>
                      <span className="block text-xs text-fg-subtle">{departmentName(team.departmentId)}</span>
                    </td>
                    <td className="border-b border-hairline/60 px-2 py-2 tabular-nums">{team.pinged}</td>
                    <td className="border-b border-hairline/60 px-2 py-2 tabular-nums">{team.interventions}</td>
                    <td className="border-b border-hairline/60 px-2 py-2 tabular-nums">{team.handled}</td>
                    <td className="border-b border-hairline/60 px-2 py-2 tabular-nums">{team.severe}</td>
                    <td className="border-b border-hairline/60 px-2 py-2 tabular-nums">
                      {duration(team.arrival)}
                      <span className="block text-xs text-fg-subtle">{team.arrival.n} măsurate</span>
                    </td>
                    <td className="border-b border-hairline/60 px-2 py-2 tabular-nums">{duration(team.resolution)}</td>
                    <td className="border-b border-hairline/60 px-2 py-2 tabular-nums">{team.escalated}</td>
                    <td className="border-b border-hairline/60 px-2 py-2 tabular-nums">{team.declined}</td>
                    <td className="border-b border-hairline/60 px-2 py-2 tabular-nums">{team.unanswered}</td>
                    <td className="border-b border-hairline/60 px-2 py-2 tabular-nums">{team.completion === null ? "–" : `${Math.round(team.completion * 100)}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs leading-relaxed text-fg-subtle">
          Nu e un clasament. Un timp mai mare nu înseamnă automat o echipă slabă: contează gravitatea incidentelor alocate (coloana „Critice/ridicate”), distanța
          până la incident, câte au fost măsurate și cât de ocupată era echipa. Sosirea = de la trimiterea echipei până la „Am ajuns”.
        </p>
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Risk heatmap
// ---------------------------------------------------------------------------

export const RISK_COLOR: Record<RiskLevel, string> = {
  none: "rgb(140 190 255 / 0.10)",
  low: "#3dfca3",
  moderate: "#ffe14a",
  high: "#ffb04a",
  critical: "#ff4f6e",
};

/**
 * Hartă de risc pe zone. Adaptorul de geometrie e separat: azi folosește planul schematic al zonelor
 * (`ZONES`: centru + lățime/adâncime, aceleași coordonate ca harta 3D). Când harta 3D expune contururi reale,
 * `ZoneShape` se poate înlocui fără să se schimbe calculul riscului.
 */
export interface ZoneShape {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export function schematicShapes(): ZoneShape[] {
  return ZONES.map((zone) => ({ id: zone.id, name: zone.name, x: zone.x - zone.width / 2, y: zone.y - zone.depth / 2, width: zone.width, height: zone.depth }));
}

export function RiskMap({ zones, selected, onSelect, compact = false }: { zones: ZoneRisk[]; selected: string | null; onSelect?: (id: string) => void; compact?: boolean }) {
  const shapes = schematicShapes();
  const byId = new Map(zones.map((zone) => [zone.zoneId, zone]));
  return (
    <svg viewBox="0 0 106 66" className="h-auto w-full" role="group" aria-label="Harta schematică a riscului pe zone">
      <defs>
        <pattern id="intel-grid" width="5" height="5" patternUnits="userSpaceOnUse">
          <path d="M 5 0 L 0 0 0 5" fill="none" stroke="rgb(140 190 255 / 0.07)" strokeWidth="0.2" />
        </pattern>
      </defs>
      <rect x="0" y="0" width="106" height="66" rx="2" fill="url(#intel-grid)" />
      {shapes.map((shape) => {
        const risk = byId.get(shape.id);
        const level = risk?.level ?? "none";
        const color = RISK_COLOR[level];
        const isSelected = selected === shape.id;
        const label = `${shape.name}: ${RISK_LABEL[level]}, ${risk?.count ?? 0} incidente`;
        return (
          <g
            key={shape.id}
            role={onSelect ? "button" : undefined}
            tabIndex={onSelect ? 0 : undefined}
            aria-label={label}
            aria-pressed={onSelect ? isSelected : undefined}
            onClick={() => onSelect?.(shape.id)}
            onKeyDown={(event) => {
              if (onSelect && (event.key === "Enter" || event.key === " ")) {
                event.preventDefault();
                onSelect(shape.id);
              }
            }}
            className={onSelect ? "cursor-pointer outline-none [&:focus-visible>rect]:stroke-[var(--color-focus)]" : undefined}
          >
            <title>{label}</title>
            <rect
              x={shape.x}
              y={shape.y}
              width={shape.width}
              height={shape.height}
              rx="1.2"
              fill={level === "none" ? color : `${color}40`}
              stroke={level === "none" ? "rgb(140 190 255 / 0.25)" : color}
              strokeWidth={isSelected ? 0.8 : 0.35}
              style={level === "none" ? undefined : { filter: `drop-shadow(0 0 ${level === "critical" ? 2.4 : 1.4}px ${color})` }}
              className="transition-[stroke-width] duration-200"
            />
            {!compact && (
              <text x={shape.x + shape.width / 2} y={shape.y + shape.height / 2 - (risk?.count ? 0.6 : -0.9)} textAnchor="middle" className="pointer-events-none fill-fg text-[2.1px] font-semibold">
                {shape.name}
              </text>
            )}
            {risk && risk.count > 0 && (
              <text x={shape.x + shape.width / 2} y={shape.y + shape.height / 2 + 2.6} textAnchor="middle" className="pointer-events-none fill-fg font-sign text-[3.2px] font-bold">
                {risk.count}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

const MAP_TONES =
  "[--map-panel:#0c1730] [--color-surface:rgb(59_130_255/0.12)] [--color-raised:rgb(59_130_255/0.22)] [--color-line:rgb(140_190_255/0.36)] [--color-ink:var(--color-fg)]";

export function HeatmapSection({ report }: { report: AuditReport }) {
  const [selected, setSelected] = useState<string | null>(() => report.zones.find((zone) => zone.count > 0)?.zoneId ?? null);
  const [view, setView] = useState<"3d" | "plan">("3d");
  const [incidentId, setIncidentId] = useState<string | null>(null);
  const zone = report.zones.find((item) => item.zoneId === selected) ?? null;
  const incidents = useMemo(() => report.records.map((record) => record.incident), [report.records]);
  const heat = useMemo(
    () => ({
      source: riskHeatSource(report.zones),
      layerLabel: "Risc pe zone (din incidente)",
      banner: "Risc pe zone: calculat din incidentele zilei selectate",
      legend: { title: "Risc pe zone · din incidente", levels: RISK_HEAT_LEVELS },
    }),
    [report.zones],
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Panel
          eyebrow="Festival risk heatmap"
          title="Riscul pe zone"
          actions={
            <Segmented
              label="Vizualizare"
              value={view}
              options={[
                { id: "3d", label: "Hartă 3D" },
                { id: "plan", label: "Plan schematic" },
              ]}
              onChange={setView}
            />
          }
        >
          {view === "3d" ? (
            <div className={`relative h-[min(38rem,75dvh)] overflow-hidden rounded-xl ${MAP_TONES}`}>
              <FestivalMap
                key={report.day}
                incidents={incidents}
                selectedId={incidentId}
                onSelect={(id) => {
                  setIncidentId(id);
                  setSelected(report.records.find((record) => record.incident.id === id)?.incident.zoneId ?? selected);
                }}
                onSelectZone={setSelected}
                heat={heat}
              />
            </div>
          ) : (
            <RiskMap zones={report.zones} selected={selected} onSelect={setSelected} />
          )}
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <ul className="flex flex-wrap gap-3 text-xs text-fg-muted">
              {(["low", "moderate", "high", "critical"] as RiskLevel[]).map((level) => (
                <li key={level} className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-sm" style={{ background: RISK_COLOR[level], boxShadow: `0 0 6px ${RISK_COLOR[level]}` }} />
                  {RISK_LABEL[level]}
                </li>
              ))}
            </ul>
            <p className="text-xs text-fg-subtle">
              {view === "3d"
                ? "Harta 3D a festivalului (aceeași ca în Command Center și Field App). Stratul de căldură = riscul pe zone; marcajele = incidentele zilei. Apasă o zonă."
                : "Plan schematic al zonelor (nu hartă geografică exactă), folosit și în raportul PDF."}
            </p>
          </div>
        </Panel>

        <Panel eyebrow="Zona selectată" title={zone ? zoneName(zone.zoneId) : "Alege o zonă"}>
          {!zone ? (
            <Empty>Apasă pe o zonă din hartă.</Empty>
          ) : zone.count === 0 ? (
            <Empty>Niciun incident în această zonă în selecția curentă.</Empty>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <span className="rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider" style={{ background: `${RISK_COLOR[zone.level]}22`, color: RISK_COLOR[zone.level], boxShadow: `inset 0 0 0 1px ${RISK_COLOR[zone.level]}66` }}>
                  {RISK_LABEL[zone.level]}
                </span>
                <span className="text-sm text-fg-muted">scor {zone.score}</span>
              </div>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs text-fg-subtle">Incidente</dt>
                  <dd className="font-sign text-3xl font-bold text-fg">{zone.count}</dd>
                </div>
                <div>
                  <dt className="text-xs text-fg-subtle">Răspuns mediu</dt>
                  <dd className="font-sign text-3xl font-bold text-fg">{duration(zone.response)}</dd>
                  <dd className="text-xs text-fg-subtle">{zone.response.n} măsurate</dd>
                </div>
              </dl>
              <div>
                <p className="mb-1.5 text-xs text-fg-subtle">Gravitate</p>
                <div className="flex h-2.5 overflow-hidden rounded-full bg-white/[0.04]">
                  {SEVERITY_ORDER.map((severity) =>
                    zone.severity[severity] ? <span key={severity} title={`${SEVERITY_LABEL[severity]}: ${zone.severity[severity]}`} style={{ width: `${(zone.severity[severity] / zone.count) * 100}%`, background: SEVERITY_COLOR[severity] }} /> : null,
                  )}
                </div>
                <p className="mt-1.5 text-xs text-fg-muted">{SEVERITY_ORDER.filter((severity) => zone.severity[severity]).map((severity) => `${SEVERITY_LABEL[severity]} ${zone.severity[severity]}`).join(" · ") || "neanalizate"}</p>
              </div>
              <div>
                <p className="mb-1.5 text-xs text-fg-subtle">Tipuri de incidente</p>
                <ul className="flex flex-wrap gap-1.5">
                  {zone.categories.map((category) => (
                    <li key={category.id} className={`rounded-full border px-2.5 py-0.5 text-xs ${zone.repeated.includes(category.id) ? "border-high/50 text-high" : "border-hairline text-fg-muted"}`}>
                      {categoryLabel(category.id === "none" ? null : category.id)} · {category.count}
                    </li>
                  ))}
                </ul>
                {zone.repeated.length > 0 && <p className="mt-1.5 text-xs text-high">Probleme repetate în zonă (portocaliu).</p>}
              </div>
              <div>
                <p className="text-xs text-fg-subtle">Evoluția pe parcursul zilei ({HOURS[0]} → {HOURS[0]})</p>
                <Sparkline values={zone.hourly} color={RISK_COLOR[zone.level]} label={`Incidente pe oră în ${zoneName(zone.zoneId)}`} />
              </div>
            </div>
          )}
        </Panel>
      </div>

      <Panel eyebrow="Clasament" title="Zone după risc">
        {report.zones.every((item) => item.count === 0) ? (
          <Empty>Niciun incident în selecție.</Empty>
        ) : (
          <BarChart
            title="Scorul de risc pe zone"
            rows={report.zones
              .filter((item) => item.count > 0)
              .map((item) => ({ id: item.zoneId, label: zoneName(item.zoneId), value: item.score, color: RISK_COLOR[item.level], note: `${item.count} inc. · ${item.crowd} mulțime` }))}
          />
        )}
        <p className="mt-3 text-xs leading-relaxed text-fg-subtle">
          Scorul e transparent: gravitate (critică {RISK_WEIGHTS.critica}, ridicată {RISK_WEIGHTS.ridicata}, medie {RISK_WEIGHTS.medie}, scăzută {RISK_WEIGHTS.scazuta}, neanalizat {RISK_WEIGHTS.none}) + 1 pe incident de
          mulțime/acces + 1 pe categorie repetată + 2 dacă răspunsul mediu depășește 10 minute. Verde ≤ 3 · galben ≤ 7 · portocaliu ≤ 12 · roșu peste 12.
          {report.unknownZone.length > 0 && ` ${report.unknownZone.length} incidente au o zonă care nu mai există în plan și nu apar pe hartă.`}
        </p>
      </Panel>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Timeline
// ---------------------------------------------------------------------------

export function TimelineSection({ report, allRecords, filters }: { report: AuditReport; allRecords: HistoryRecord[]; filters: IntelFilters }) {
  const [incidentId, setIncidentId] = useState<string>("all");
  const [group, setGroup] = useState<string>("all");
  const kinds = group === "all" ? null : (TIMELINE_GROUPS.find((item) => item.id === group)?.kinds ?? null);
  const list = useMemo(() => festivalTimeline(allRecords, filters, { incidentId, kinds }), [allRecords, filters, incidentId, kinds]);
  const incidents = useMemo(() => [...new Set(report.timeline.map((entry) => entry.record.incident.id))], [report.timeline]);

  return (
    <Panel
      eyebrow="Interactive incident timeline"
      title="Cronologia zilei"
      actions={
        <div className="flex flex-wrap gap-2">
          <label className="text-xs text-fg-muted">
            <span className="sr-only">Incident</span>
            <select value={incidentId} onChange={(event) => setIncidentId(event.target.value)} className="rounded-[var(--radius-control)] border border-hairline bg-glass px-3 py-2 text-sm text-fg">
              <option value="all">Toate incidentele</option>
              {incidents.map((id) => (
                <option key={id} value={id}>
                  {shortId(id)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-fg-muted">
            <span className="sr-only">Tip eveniment</span>
            <select value={group} onChange={(event) => setGroup(event.target.value)} className="rounded-[var(--radius-control)] border border-hairline bg-glass px-3 py-2 text-sm text-fg">
              <option value="all">Toate tipurile</option>
              {TIMELINE_GROUPS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      }
    >
      {list.length === 0 ? (
        <Empty>Niciun eveniment înregistrat pentru filtrele alese.</Empty>
      ) : (
        <ol className="relative max-h-[42rem] space-y-1 overflow-y-auto pr-1 before:absolute before:bottom-2 before:left-[4.6rem] before:top-2 before:w-px before:bg-linear-to-b before:from-accent/50 before:via-hairline before:to-ai/40">
          {list.map(({ item, record }) => (
            <li key={item.key} className="group relative grid grid-cols-[4rem_1rem_minmax(0,1fr)] items-start gap-2 rounded-lg px-1 py-1.5 transition-colors hover:bg-accent/[0.04]">
              <time className="pt-0.5 text-right font-mono text-xs tabular-nums text-fg-muted">{formatClock(item.ms)}</time>
              <span className="relative z-10 mt-1 flex justify-center">
                <StatusDot tone={KIND_TONE[item.kind]} />
              </span>
              <div className="min-w-0">
                <p className="text-sm text-fg">
                  <span className="font-semibold">{itemTitle(item)}</span>
                  <span className="text-fg-subtle"> · </span>
                  <span className="font-mono text-xs text-accent">{shortId(record.incident.id)}</span>
                  {record.severity && (
                    <span className="ml-2 inline-flex items-center gap-1 text-xs text-fg-muted">
                      <span className="size-1.5 rounded-full" style={{ background: SEVERITY_COLOR[record.severity] }} />
                      {SEVERITY_LABEL[record.severity]}
                    </span>
                  )}
                </p>
                <p className="text-xs leading-relaxed text-fg-subtle">
                  {[
                    record.incident.triage?.type,
                    zoneName(record.incident.zoneId),
                    record.departmentId ? departmentName(record.departmentId) : null,
                    item.actor && !item.teamId ? item.actor : null,
                    ...itemDetails(item),
                    item.text,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-3 text-xs text-fg-subtle">
        {list.length} evenimente din istoricul incidentelor și jurnalul operațional, în ordine cronologică. Ziua, departamentul, gravitatea, zona și intervalul orar vin din
        filtrele de sus.
      </p>
    </Panel>
  );
}
