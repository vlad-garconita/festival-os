import { createPortal } from "react-dom";
import { BrandLogo } from "@/components/brand";
import { HISTORY_LABEL, SEVERITY_COLOR, SEVERITY_LABEL, departmentName, teamName, zoneName } from "@/lib/labels";
import { categoryLabel, formatClock, formatDayLong, itemDetails, itemTitle, shortId } from "../history-format";
import { SEVERITY_ORDER } from "../history-model";
import { BarChart, Donut, LineChart } from "./charts";
import { RISK_LABEL, reportTitle, stamp } from "./export";
import { InsightsView } from "./insights-panel";
import type { AuditInsightsResult } from "./insights-store";
import { hourLabel, hourlySeries, type AuditReport } from "./model";
import { RISK_COLOR, RiskMap } from "./sections";
import { factualSummary } from "./summary";
import { duration } from "./ui";

const HOURS = Array.from({ length: 24 }, (_, i) => hourLabel(i));

function Section({ n, title, children, pageBreak = false }: { n: number; title: string; children: React.ReactNode; pageBreak?: boolean }) {
  return (
    <section className={`print-section mb-7 ${pageBreak ? "print-break" : ""}`}>
      <h2 className="mb-3 border-b border-hairline pb-1.5 font-sign text-xl font-bold tracking-wide text-fg">
        <span className="mr-2 text-accent">{String(n).padStart(2, "0")}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

const TD = "border-b border-hairline/60 px-1.5 py-1";
const TH = "border-b border-hairline px-1.5 py-1 text-left font-semibold uppercase text-fg-muted";

/** Raportul executiv pentru tipărire / „Salvează ca PDF”. Graficele sunt SVG, deci intră în document. */
export function PrintReport({ report, insights }: { report: AuditReport; insights: AuditInsightsResult | null }) {
  const o = report.overview;
  const total = hourlySeries(report.records, "total", {});
  const severity = report.severity;
  const content = (
    <div className="intel-print ds-scope bg-bg p-2 text-[11px] leading-relaxed text-fg">
      <header className="mb-7 flex items-start justify-between gap-6 border-b border-accent/40 pb-4">
        <div>
          {/* priority: altfel imaginea se încarcă leneș și lipsește din PDF, fiindcă raportul e ascuns pe ecran */}
          <BrandLogo className="h-10 w-auto" priority />
          <p className="mt-1 text-xs uppercase tracking-[0.3em] text-fg-muted">Executive audit report</p>
        </div>
        <div className="text-right text-xs text-fg-muted">
          <p className="text-base font-semibold text-fg">{report.festival.name}</p>
          <p>{formatDayLong(report.day)}</p>
          <p>
            Ziua operațională {stamp(report.window.start)} → {stamp(report.window.end)}
          </p>
          <p>
            {report.final ? "Raport final" : "Raport provizoriu (ziua în curs)"} · generat {stamp(report.generatedAt)}
          </p>
        </div>
      </header>

      <Section n={1} title="Executive summary">
        {insights?.insights.summary.text && <p className="mb-2 text-sm text-fg">{insights.insights.summary.text}</p>}
        <ul className="list-disc space-y-1 pl-5 text-fg-muted">
          {factualSummary(report).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Section>

      <Section n={2} title="KPI overview">
        <div className="grid grid-cols-4 gap-2">
          {[
            ["Total incidente", o.total],
            ["Critice", o.critical],
            ["Gravitate ridicată", o.high],
            ["Rezolvate", o.resolved],
            ["Încă deschise", o.open],
            ["Răspuns mediu", duration(o.response)],
            ["Rezolvare medie", duration(o.resolution)],
            ["Intervenții echipe", o.interventions],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg border border-hairline p-2">
              <p className="text-[9px] uppercase tracking-[0.14em] text-fg-muted">{label}</p>
              <p className="font-sign text-2xl font-bold text-fg">{value}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[10px] text-fg-subtle">
          Răspuns: raportare → intervenție începută ({o.response.n} măsurători). Rezolvare: raportare → rezolvat ({o.resolution.n}).
          {report.comparison.total.previous !== null && ` Ziua precedentă: ${report.comparison.total.previous} incidente.`}
        </p>
      </Section>

      <Section n={3} title="Analiza incidentelor">
        {report.records.length === 0 ? (
          <p className="text-fg-muted">Nu există incidente în selecție.</p>
        ) : (
          <>
            <LineChart title="Incidente pe oră" labels={HOURS} series={total} height={190} />
            <div className="mt-4 grid grid-cols-[1fr_auto] items-center gap-6">
              <BarChart
                title="Incidente pe categorii"
                rows={report.categories.map((row) => ({
                  id: row.id,
                  label: categoryLabel(row.id === "none" ? null : row.id),
                  value: row.count,
                  segments: SEVERITY_ORDER.map((s) => ({ label: SEVERITY_LABEL[s], value: row.severity[s], color: SEVERITY_COLOR[s] })).concat({ label: "Neanalizat", value: row.severity.none, color: "#4b5872" }),
                }))}
              />
              <Donut
                total={report.records.length}
                label="Gravitate"
                parts={[...SEVERITY_ORDER.map((s) => ({ label: SEVERITY_LABEL[s], value: severity[s], color: SEVERITY_COLOR[s] })), { label: "Neanalizat", value: severity.none, color: "#4b5872" }]}
              />
            </div>
            <table className="mt-4 w-full border-separate border-spacing-0 text-[10px]">
              <thead>
                <tr>
                  {["ID", "Raportat", "Categorie", "Gravitate", "Zonă", "Echipa", "Intervenție", "Rezolvat", "Status"].map((h) => (
                    <th key={h} className={TH}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.records.map((r) => (
                  <tr key={r.incident.id}>
                    <td className={`${TD} font-mono`}>{shortId(r.incident.id)}</td>
                    <td className={TD}>{formatClock(r.reportedAt, false)}</td>
                    <td className={TD}>{categoryLabel(r.category.id)}</td>
                    <td className={TD}>{r.severity ? SEVERITY_LABEL[r.severity] : "—"}</td>
                    <td className={TD}>{zoneName(r.incident.zoneId)}</td>
                    <td className={TD}>{r.incident.teamId ? teamName(r.incident.teamId) : "—"}</td>
                    <td className={TD}>{formatClock(r.startedAt, false)}</td>
                    <td className={TD}>{formatClock(r.resolvedAt, false)}</td>
                    <td className={TD}>{HISTORY_LABEL[r.incident.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Section>

      <Section n={4} title="Analiza echipelor" pageBreak>
        <BarChart
          title="Intervenții pe departament"
          rows={report.departmentPerformance.filter((d) => d.interventions > 0).map((d) => ({ id: d.departmentId, label: departmentName(d.departmentId), value: d.interventions }))}
        />
        <table className="mt-4 w-full border-separate border-spacing-0 text-[10px]">
          <thead>
            <tr>
              {["Echipa", "Notificată", "Intervenții", "Alocate", "Critice/ridicate", "Sosire medie", "Rezolvare medie", "Întăriri", "Refuzuri", "Fără răspuns", "Finalizare"].map((h) => (
                <th key={h} className={TH}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {report.teams
              .filter((t) => t.pinged + t.handled + t.interventions > 0)
              .map((t) => (
                <tr key={t.teamId}>
                  <td className={TD}>{teamName(t.teamId)}</td>
                  <td className={TD}>{t.pinged}</td>
                  <td className={TD}>{t.interventions}</td>
                  <td className={TD}>{t.handled}</td>
                  <td className={TD}>{t.severe}</td>
                  <td className={TD}>{duration(t.arrival)}</td>
                  <td className={TD}>{duration(t.resolution)}</td>
                  <td className={TD}>{t.escalated}</td>
                  <td className={TD}>{t.declined}</td>
                  <td className={TD}>{t.unanswered}</td>
                  <td className={TD}>{t.completion === null ? "–" : `${Math.round(t.completion * 100)}%`}</td>
                </tr>
              ))}
          </tbody>
        </table>
        <p className="mt-2 text-[10px] text-fg-subtle">Timpii nu sunt un clasament: depind de gravitate, distanță și disponibilitatea echipelor.</p>
      </Section>

      <Section n={5} title="Risk heatmap (plan schematic al zonelor)">
        <div className="grid grid-cols-[1.3fr_1fr] gap-4">
          <RiskMap zones={report.zones} selected={null} />
          <table className="w-full border-separate border-spacing-0 self-start text-[10px]">
            <thead>
              <tr>
                {["Zonă", "Inc.", "Critice", "Răspuns", "Nivel"].map((h) => (
                  <th key={h} className={TH}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.zones
                .filter((z) => z.count > 0)
                .map((z) => (
                  <tr key={z.zoneId}>
                    <td className={TD}>{zoneName(z.zoneId)}</td>
                    <td className={TD}>{z.count}</td>
                    <td className={TD}>{z.severity.critica}</td>
                    <td className={TD}>{duration(z.response)}</td>
                    <td className={TD} style={{ color: RISK_COLOR[z.level] }}>
                      {RISK_LABEL[z.level]}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section n={6} title="Timeline-ul evenimentelor" pageBreak>
        {report.timeline.length === 0 ? (
          <p className="text-fg-muted">Niciun eveniment înregistrat.</p>
        ) : (
          <table className="w-full border-separate border-spacing-0 text-[10px]">
            <thead>
              <tr>
                {["Ora", "Incident", "Eveniment", "Detalii"].map((h) => (
                  <th key={h} className={TH}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.timeline.map(({ item, record }) => (
                <tr key={item.key}>
                  <td className={`${TD} whitespace-nowrap font-mono`}>{formatClock(item.ms)}</td>
                  <td className={`${TD} font-mono`}>{shortId(record.incident.id)}</td>
                  <td className={TD}>{itemTitle(item)}</td>
                  <td className={TD}>{[...itemDetails(item), item.text].filter(Boolean).join(" · ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section n={7} title="AI operational insights" pageBreak>
        {insights ? <InsightsView result={insights} /> : <p className="text-fg-muted">Analiza AI nu a fost generată pentru această selecție.</p>}
      </Section>

      <Section n={8} title="Concluzii și recomandări">
        {insights && insights.insights.recommendations.length > 0 ? (
          <ul className="list-disc space-y-1 pl-5">
            {insights.insights.recommendations.map((item, i) => (
              <li key={i}>
                <span className="font-semibold">{item.action}</span> {item.reason}
              </li>
            ))}
          </ul>
        ) : (
          <ul className="list-disc space-y-1 pl-5 text-fg-muted">
            {factualSummary(report).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        <p className="mt-3 text-[10px] text-fg-subtle">{reportTitle(report)} · date din Supabase (incidents, incident_events) · recomandările sunt sugestii, nu decizii executate.</p>
      </Section>
    </div>
  );
  return createPortal(content, document.body);
}
