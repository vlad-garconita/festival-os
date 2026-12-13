import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusDot } from "@/components/ui/status-dot";
import { surfaceClass } from "@/components/ui/surface";
import { DEPARTMENTS, ZONES } from "@/lib/mock-data";
import { SEVERITY_LABEL, departmentName, zoneName } from "@/lib/labels";
import type { DepartmentId, Severity } from "@/lib/types";
import { formatDayLong, formatDayShort } from "../history-format";
import { SEVERITY_ORDER, type HistoryRecord } from "../history-model";
import type { AuditAccess } from "./access";
import { AUDIT_CONFIG } from "./config";
import { RISK_LABEL, downloadXlsx, stamp } from "./export";
import { InsightsSection } from "./insights-panel";
import { insightsKey, useStoredInsights } from "./insights-store";
import { archiveRows, buildAuditReport, defaultFilters, hourLabel, operationalDays, type IntelFilters } from "./model";
import { PrintReport } from "./print-report";
import { AnalyticsSection, HeatmapSection, OverviewSection, TeamsSection, TimelineSection } from "./sections";
import { factualSummary } from "./summary";
import { Empty, Panel, duration } from "./ui";
import "./intel.css";

type Section = "overview" | "analytics" | "teams" | "heatmap" | "timeline" | "insights" | "archive";

const SECTIONS: { id: Section; label: string }[] = [
  { id: "overview", label: "Audit overview" },
  { id: "analytics", label: "Incident analytics" },
  { id: "teams", label: "Team performance" },
  { id: "heatmap", label: "Risk heatmap" },
  { id: "timeline", label: "Incident timeline" },
  { id: "insights", label: "AI insights" },
  { id: "archive", label: "Daily reports archive" },
];

const HOURS = Array.from({ length: 25 }, (_, i) => i);
const SELECT = "w-full rounded-[var(--radius-control)] border border-hairline bg-glass px-3 py-2 text-sm text-fg outline-none transition-colors hover:border-hairline-strong focus-visible:border-accent";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-fg-muted">{label}</span>
      {children}
    </label>
  );
}

export function IntelCenter({ records, access, onOpenIncident }: { records: HistoryRecord[]; access: Exclude<AuditAccess, { status: "checking" | "denied" }>; onOpenIncident: (id: string) => void }) {
  const days = useMemo(() => operationalDays(records), [records]);
  const locked: DepartmentId | null = access.status === "manager" ? access.departmentId : null;
  const [filters, setFilters] = useState<IntelFilters | null>(null);
  const [section, setSection] = useState<Section>("overview");
  // Momentul generării: raportul se recalculează din datele live; butonul îl regenerează manual.
  const [generatedAt, setGeneratedAt] = useState(() => Date.now());
  const [justGenerated, setJustGenerated] = useState(false);
  const [printing, setPrinting] = useState(false);

  const active = useMemo<IntelFilters | null>(() => filters ?? (days[0] ? { ...defaultFilters(days[0]), department: locked ?? "all" } : null), [filters, days, locked]);
  const scoped = useMemo(() => (locked ? records.filter((record) => record.departmentId === locked) : records), [records, locked]);
  const report = useMemo(() => (active ? buildAuditReport(scoped, { ...active, department: locked ?? active.department }, generatedAt) : null), [scoped, active, locked, generatedAt]);
  const insights = useStoredInsights(report ? insightsKey(report.day, report.filters) : "");
  const archive = useMemo(() => (section === "archive" ? archiveRows(scoped, days, generatedAt) : []), [section, scoped, days, generatedAt]);

  // Generare automată: la trecerea pragului de final de zi, raportul zilei se închide (devine final) singur.
  useEffect(() => {
    if (!report || report.final) return;
    const wait = Math.min(report.window.end - Date.now() + 1000, 2_147_000_000);
    const timer = setTimeout(() => setGeneratedAt(Date.now()), Math.max(1000, wait));
    return () => clearTimeout(timer);
  }, [report]);

  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener("afterprint", done);
    const frame = requestAnimationFrame(() => setTimeout(() => window.print(), 50));
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("afterprint", done);
    };
  }, [printing]);

  if (!active || !report) {
    return <Empty>Nu există încă incidente cu oră de raportare: raportul zilnic nu poate fi completat. Apare automat după primul incident.</Empty>;
  }

  const update = (patch: Partial<IntelFilters>) => {
    setFilters({ ...active, ...patch });
    setJustGenerated(false);
  };

  function regenerate() {
    setGeneratedAt(Date.now());
    setJustGenerated(true);
  }

  return (
    <div className="space-y-4">
      <div className={`${surfaceClass("panel")} relative overflow-hidden p-4`}>
        <span aria-hidden className="pointer-events-none absolute inset-x-8 top-0 h-px bg-linear-to-r from-transparent via-ai/60 to-transparent" />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.18em] text-ai-text">Operational intelligence center</p>
            <h2 className="mt-1 font-sign text-3xl font-bold tracking-wide text-fg">{formatDayLong(report.day)}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-fg-muted">
              <StatusDot tone={report.final ? "done" : "accent"} live={!report.final} />
              {report.final ? "Raport final: ziua operațională s-a încheiat" : "Raport provizoriu: ziua e în curs și se actualizează live"}
              <span className="text-fg-subtle">
                · {hourLabel(0)} → {hourLabel(0)} ({AUDIT_CONFIG.timeZone}) · generat {stamp(report.generatedAt)}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={regenerate}>
              Generează raportul
            </Button>
            <Button variant="secondary" size="sm" onClick={() => setPrinting(true)} disabled={printing}>
              Export PDF
            </Button>
            <Button variant="primary" size="sm" onClick={() => downloadXlsx(report, insights)}>
              Export Excel
            </Button>
          </div>
        </div>
        {justGenerated && (
          <p role="status" className="mt-3 rounded-lg border border-done/40 bg-done/10 px-3 py-2 text-sm text-fg">
            Raport generat din datele curente ({report.records.length} incidente, {report.timeline.length} evenimente). Regenerarea nu creează duplicate: același raport e recalculat.
          </p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
          <Field label="Festival">
            <select className={SELECT} value={AUDIT_CONFIG.festivalId} disabled>
              <option value={AUDIT_CONFIG.festivalId}>{AUDIT_CONFIG.festivalName}</option>
            </select>
          </Field>
          <Field label="Zi operațională">
            <select className={SELECT} value={active.day} onChange={(event) => update({ day: event.target.value })}>
              {days.map((day) => (
                <option key={day} value={day}>
                  {formatDayShort(day)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="De la ora">
            <select className={SELECT} value={active.fromHour} onChange={(event) => update({ fromHour: Math.min(Number(event.target.value), active.toHour - 1) })}>
              {HOURS.slice(0, 24).map((i) => (
                <option key={i} value={i}>
                  {hourLabel(i)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Până la ora">
            <select className={SELECT} value={active.toHour} onChange={(event) => update({ toHour: Math.max(Number(event.target.value), active.fromHour + 1) })}>
              {HOURS.slice(1).map((i) => (
                <option key={i} value={i}>
                  {i === 24 ? `${hourLabel(0)} (finalul zilei)` : hourLabel(i)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Departament">
            <select className={SELECT} value={locked ?? active.department} disabled={locked !== null} onChange={(event) => update({ department: event.target.value as IntelFilters["department"] })}>
              <option value="all">Toate</option>
              {DEPARTMENTS.map((department) => (
                <option key={department.id} value={department.id}>
                  {department.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Gravitate">
            <select className={SELECT} value={active.severity} onChange={(event) => update({ severity: event.target.value as Severity | "all" })}>
              <option value="all">Toate</option>
              {SEVERITY_ORDER.map((severity) => (
                <option key={severity} value={severity}>
                  {SEVERITY_LABEL[severity]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Zonă">
            <select className={SELECT} value={active.zone} onChange={(event) => update({ zone: event.target.value })}>
              <option value="all">Toate</option>
              {ZONES.map((zone) => (
                <option key={zone.id} value={zone.id}>
                  {zone.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {locked && <p className="mt-3 text-xs text-fg-subtle">Ești conectat ca manager: vezi doar datele departamentului {departmentName(locked)}.</p>}
      </div>

      <nav aria-label="Secțiuni audit" className="-mx-1 overflow-x-auto px-1">
        <div role="tablist" className={`${surfaceClass("card")} inline-flex min-w-max gap-1 p-1`}>
          {SECTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={section === item.id}
              onClick={() => setSection(item.id)}
              className={`rounded-[calc(var(--radius-control)-2px)] px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors duration-200 ${
                section === item.id ? "bg-accent/15 text-accent-strong shadow-[inset_0_0_0_1px_rgb(57_230_255/0.45)]" : "text-fg-muted hover:text-fg"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </nav>

      <div key={section} className="ds-enter">
        {section === "overview" && (
          <div className="space-y-4">
            <OverviewSection report={report} />
            <Panel eyebrow="Executive summary" title="Rezumatul factual al zilei">
              <ul className="space-y-1.5 text-sm leading-relaxed text-fg-muted">
                {factualSummary(report).map((line) => (
                  <li key={line} className="flex gap-2">
                    <span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-accent" />
                    {line}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-fg-subtle">Propoziții calculate direct din date, fără AI. Concluziile AI sunt în secțiunea „AI insights”.</p>
            </Panel>
          </div>
        )}
        {section === "analytics" && <AnalyticsSection report={report} onOpenIncident={onOpenIncident} />}
        {section === "teams" && <TeamsSection report={report} allRecords={scoped} days={days} />}
        {section === "heatmap" && <HeatmapSection key={report.day} report={report} />}
        {section === "timeline" && <TimelineSection report={report} allRecords={scoped} filters={report.filters} />}
        {section === "insights" && <InsightsSection report={report} />}
        {section === "archive" && (
          <Panel eyebrow="Daily reports archive" title="Rapoartele zilelor de festival">
            <div className="-mx-2 overflow-x-auto">
              <table className="w-full min-w-[48rem] border-separate border-spacing-0 text-left text-sm">
                <thead>
                  <tr className="text-[0.6875rem] uppercase tracking-[0.12em] text-fg-muted">
                    {["Zi operațională", "Stare", "Incidente", "Critice", "Rezolvate", "Deschise", "Răspuns mediu", "Zona cu risc maxim", ""].map((head) => (
                      <th key={head} scope="col" className="border-b border-hairline px-2 py-2 font-semibold">
                        {head}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {archive.map((row) => (
                    <tr key={row.day} className="transition-colors hover:bg-accent/[0.04]">
                      <td className="border-b border-hairline/60 px-2 py-2 font-semibold text-fg">{formatDayLong(row.day)}</td>
                      <td className="border-b border-hairline/60 px-2 py-2 text-fg-muted">{row.final ? "Final" : "Provizoriu"}</td>
                      <td className="border-b border-hairline/60 px-2 py-2 tabular-nums">{row.overview.total}</td>
                      <td className="border-b border-hairline/60 px-2 py-2 tabular-nums">{row.overview.critical}</td>
                      <td className="border-b border-hairline/60 px-2 py-2 tabular-nums">{row.overview.resolved}</td>
                      <td className="border-b border-hairline/60 px-2 py-2 tabular-nums">{row.overview.open}</td>
                      <td className="border-b border-hairline/60 px-2 py-2 tabular-nums">{duration(row.overview.response)}</td>
                      <td className="border-b border-hairline/60 px-2 py-2 text-fg-muted">{row.topZone ? zoneName(row.topZone) : "—"}</td>
                      <td className="border-b border-hairline/60 px-2 py-2 text-right">
                        <button
                          type="button"
                          className="text-sm font-semibold text-accent underline-offset-4 hover:underline"
                          onClick={() => {
                            update({ day: row.day });
                            setSection("overview");
                          }}
                        >
                          Deschide
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-fg-subtle">
              Fiecare raport e calculat din datele salvate în Supabase pentru ziua lui ({hourLabel(0)} → {hourLabel(0)}), deci arhiva e mereu completă și fără duplicate.
              O zi devine „Final” automat după ora de închidere. {RISK_LABEL.critical} și celelalte niveluri: vezi „Risk heatmap”.
            </p>
          </Panel>
        )}
      </div>

      {printing && <PrintReport report={report} insights={insights} />}
    </div>
  );
}
