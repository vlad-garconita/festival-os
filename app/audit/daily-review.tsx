"use client";

import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FilterChip } from "@/components/ui/filter-chips";
import { SelectField } from "@/components/ui/select-field";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import { surfaceClass } from "@/components/ui/surface";
import { MANAGER_DEADLINE_MS } from "@/lib/hierarchy";
import { SEVERITY_LABEL } from "@/lib/labels";
import type { Severity } from "@/lib/types";
import {
  TIMELINE_GROUPS,
  categoryLabel,
  departmentLabel,
  formatDayLong,
  formatDayShort,
  formatLongDuration,
  insightText,
  shortId,
} from "./history-format";
import { SEVERITY_ORDER, buildDailyReview, type DayKey, type HistoryRecord, type Insight, type Measured } from "./history-model";
import { HistoryMap } from "./history-map";
import { Timeline } from "./incident-register";

const SEVERITY_TONE: Record<Severity, StatusTone> = {
  critica: "critical",
  ridicata: "high",
  medie: "medium",
  scazuta: "low",
};

const INSIGHT_TONE: Record<Insight["kind"], StatusTone> = {
  recurring_type: "secondary",
  problem_zone: "high",
  unresolved: "medium",
  awaiting_decision: "accent",
  not_analyzed: "low",
  slow_decision: "high",
  ai_failure: "ai",
  declined: "high",
  reinforcements: "medium",
};

interface DailyReviewProps {
  records: HistoryRecord[];
  days: DayKey[];
  onOpenIncident: (incidentId: string) => void;
}

export function DailyReview({ records, days, onOpenIncident }: DailyReviewProps) {
  const [picked, setPicked] = useState<DayKey | null>(null);
  const day = picked && days.includes(picked) ? picked : (days[0] ?? null);

  if (!day) {
    return <p className={`${surfaceClass("panel")} p-5 text-fg`}>Nu există încă nicio zi cu incidente raportate.</p>;
  }

  const index = days.indexOf(day);
  return (
    <div className="space-y-5">
      <section aria-label="Ziua analizată" className={`${surfaceClass("panel")} flex flex-wrap items-end justify-between gap-4 p-4`}>
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-fg-muted">Daily Review</p>
          <h2 className="mt-1 font-sign text-3xl font-bold tracking-wide text-fg">{formatDayLong(day)}</h2>
          <p className="mt-1 text-xs text-fg-subtle">
            Ora festivalului (Europe/Bucharest). Un incident aparține zilei în care a fost raportat.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Button variant="secondary" size="sm" disabled={index >= days.length - 1} onClick={() => setPicked(days[index + 1])} aria-label="Ziua anterioară cu incidente">
            ‹ Anterioara
          </Button>
          <div className="w-60">
            <SelectField appearance="glass" label="Ziua" value={day} onChange={setPicked}>
              {days.map((item) => (
                <option key={item} value={item}>
                  {formatDayShort(item)} · {records.filter((record) => record.reportDay === item).length} incidente
                </option>
              ))}
            </SelectField>
          </div>
          <Button variant="secondary" size="sm" disabled={index <= 0} onClick={() => setPicked(days[index - 1])} aria-label="Ziua următoare cu incidente">
            Următoarea ›
          </Button>
        </div>
      </section>

      <DayReport key={day} records={records} day={day} onOpenIncident={onOpenIncident} />
    </div>
  );
}

function DayReport({ records, day, onOpenIncident }: { records: HistoryRecord[]; day: DayKey; onOpenIncident: (id: string) => void }) {
  const review = useMemo(() => buildDailyReview(records, day, { decisionDeadlineMs: MANAGER_DEADLINE_MS }), [records, day]);
  const { overview } = review;
  const [mapSelectedId, setMapSelectedId] = useState<string | null>(null);

  return (
    <>
      <section aria-label="Sumarul zilei" className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        <Tile label="Incidente raportate" value={overview.total} />
        <Tile
          label="Rezolvate"
          value={overview.resolved}
          tone={overview.resolved > 0 ? "text-done" : undefined}
          note={
            overview.resolved > 0
              ? [
                  `${overview.resolvedSameDay} în aceeași zi`,
                  overview.resolvedLater ? `${overview.resolvedLater} ulterior` : null,
                  overview.resolvedUnknownTime ? `${overview.resolvedUnknownTime} fără oră` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : null
          }
        />
        <Tile label="Deschise" value={overview.open} tone={overview.open > 0 ? "text-accent" : undefined} note="status final ≠ rezolvat" />
        <Tile label="Critice" value={overview.critical} tone={overview.critical > 0 ? "text-critical" : undefined} />
        <Tile
          label="Timp mediu de rezolvare"
          value={overview.resolution.averageMs === null ? "–" : formatLongDuration(overview.resolution.averageMs)}
          note={sampleNote(overview.resolution, "incident rezolvat cu timpi compleți", "incidente rezolvate cu timpi compleți")}
        />
        <Tile
          label="Timp mediu până la sosire"
          value={overview.arrival.averageMs === null ? "–" : formatLongDuration(overview.arrival.averageMs)}
          note={sampleNote(overview.arrival, "incident cu sosire confirmată (SOSIT)", "incidente cu sosire confirmată (SOSIT)")}
        />
        <Tile label="Intervenții" value={overview.interventions} note="echipe care au început lucrul în această zi" />
      </section>

      {review.carriedOver.length > 0 && (
        <p className={`${surfaceClass("card")} flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 text-sm text-fg-muted`}>
          <StatusDot tone="medium" />
          <span>
            <span className="font-semibold tabular-nums text-fg">{review.carriedOver.length}</span>{" "}
            {review.carriedOver.length === 1 ? "incident raportat într-o zi anterioară era" : "incidente raportate în zile anterioare erau"} încă
            nerezolvat{review.carriedOver.length === 1 ? "" : "e"} la începutul zilei (nu intră în totalurile de mai sus):
          </span>
          <IncidentLinks ids={review.carriedOver.map((record) => record.incident.id)} onOpen={onOpenIncident} />
        </p>
      )}

      {overview.total === 0 ? (
        <p className={`${surfaceClass("panel")} p-5 text-fg-muted`}>Niciun incident raportat în această zi.</p>
      ) : (
        <>
          <HistoryMap
            title="Harta incidentelor zilei"
            records={review.records}
            selectedId={mapSelectedId}
            onSelect={setMapSelectedId}
            onOpen={onOpenIncident}
            className="h-[34rem]"
          />
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <Panel title="Pe categorii" caption="Numărul de incidente și severitatea lor, pe categoria aleasă de raportor.">
              <CategoryTable review={review} />
            </Panel>
            <Panel
              title="Observații"
              caption={`Reguli fixe aplicate pe înregistrări, nu interpretări: tip recurent = aceeași etichetă de cel puțin două ori; zonă cu probleme = cel puțin două incidente sau unul critic; întârziere = decizie peste termenul de ${formatLongDuration(MANAGER_DEADLINE_MS)}.`}
            >
              <Insights insights={review.insights} onOpen={onOpenIncident} />
            </Panel>
          </div>
          <Panel title="Performanța departamentelor" caption="Departamentul responsabil vine din analiza incidentului. Mediile includ doar incidentele cu ambele ore înregistrate; „nemăsurabil” înseamnă că lipsesc timpii.">
            <DepartmentTable review={review} />
          </Panel>
        </>
      )}

      <Panel title="Cronologia zilei" caption="Rapoarte, statusuri, analize AI, notificări, răspunsuri, decizii, confirmări și rezolvări, din istoricul incidentelor și din jurnal.">
        <DayTimeline review={review} />
      </Panel>
    </>
  );
}

// ---------------------------------------------------------------------------

function sampleNote(measured: Measured, one: string, many: string) {
  if (measured.sample === 0) return "nemăsurabil: lipsesc timpii";
  return measured.sample === 1 ? `din 1 ${one}` : `medie din ${measured.sample} ${many}`;
}

function Tile({ label, value, note, tone }: { label: string; value: number | string; note?: string | null; tone?: string }) {
  return (
    <div className={`${surfaceClass("card")} flex flex-col px-4 py-3`}>
      <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-fg-muted">{label}</p>
      <p className={`mt-1 font-sign text-3xl font-bold leading-tight tabular-nums ${tone ?? "text-fg"}`}>{value}</p>
      {note && <p className="mt-auto pt-1 text-xs leading-snug text-fg-subtle">{note}</p>}
    </div>
  );
}

function Panel({ title, caption, children }: { title: string; caption: string; children: ReactNode }) {
  return (
    <section aria-label={title} className={`${surfaceClass("panel")} space-y-4 p-4 sm:p-5`}>
      <header>
        <h3 className="font-sign text-xl font-bold tracking-wide text-fg">{title}</h3>
        <p className="mt-1 text-xs leading-relaxed text-fg-subtle">{caption}</p>
      </header>
      {children}
    </section>
  );
}

function IncidentLinks({ ids, onOpen }: { ids: string[]; onOpen: (id: string) => void }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          onClick={() => onOpen(id)}
          title={`Deschide ${id} în registru`}
          className="rounded-full border border-hairline-strong bg-white/[0.03] px-2 py-0.5 font-mono text-[12px] text-fg-muted transition-colors duration-200 hover:border-accent/50 hover:text-accent-strong"
        >
          {shortId(id)}
        </button>
      ))}
    </span>
  );
}

const TH = "py-2 pr-3 text-left text-[12px] font-semibold uppercase tracking-[0.12em] text-fg-muted [overflow-wrap:normal]";
const TD = "[overflow-wrap:normal] py-2.5 pr-3 text-left align-top";

function CategoryTable({ review }: { review: ReturnType<typeof buildDailyReview> }) {
  const max = Math.max(1, ...review.categories.map((row) => row.count));
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[30rem] text-sm">
          <thead className="border-b border-hairline">
            <tr>
              <th scope="col" className={TH}>Categorie</th>
              <th scope="col" className={`${TH} w-[38%]`}>Incidente</th>
              <th scope="col" className={TH}>Severitate</th>
            </tr>
          </thead>
          <tbody>
            {review.categories.map((row) => (
              <tr key={row.id ?? "none"} className="border-b border-hairline last:border-b-0">
                <th scope="row" className={`${TD} font-medium ${row.id ? "text-fg" : "italic text-fg-muted"}`}>
                  {categoryLabel(row.id)}
                </th>
                <td className={TD}>
                  <span className="flex items-center gap-2" title={`${categoryLabel(row.id)}: ${row.count} incidente`}>
                    <span
                      aria-hidden
                      className="h-2 rounded-r-[4px] bg-secondary"
                      style={{ width: `${Math.max(4, (row.count / max) * 100)}%` }}
                    />
                    <span className="tabular-nums text-fg">{row.count}</span>
                  </span>
                </td>
                <td className={`${TD} text-xs`}>
                  <span className="flex flex-wrap gap-x-3 gap-y-1">
                    {SEVERITY_ORDER.filter((severity) => row.severity[severity] > 0).map((severity) => (
                      <span key={severity} className="inline-flex items-center gap-1.5 text-fg">
                        <StatusDot tone={SEVERITY_TONE[severity]} />
                        <span className="tabular-nums">{row.severity[severity]}</span>
                        <span className="text-fg-muted">{SEVERITY_LABEL[severity].toLowerCase()}</span>
                      </span>
                    ))}
                    {row.severity.none > 0 && (
                      <span className="inline-flex items-center gap-1.5 text-fg">
                        <span aria-hidden className="size-2 rounded-full border border-fg-subtle" />
                        <span className="tabular-nums">{row.severity.none}</span>
                        <span className="text-fg-muted">neanalizat</span>
                      </span>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {review.trend ? (
        <div className="space-y-2">
          <h4 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-fg-muted">Evoluție pe zilele cu date</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-hairline">
                <tr>
                  <th scope="col" className={TH}>Categorie</th>
                  {review.trend.days.map((item) => (
                    <th key={item} scope="col" className={`${TH} text-right ${item === review.day ? "text-accent" : ""}`}>
                      {formatDayShort(item)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {review.trend.rows.map((row) => (
                  <tr key={row.id ?? "none"} className="border-b border-hairline last:border-b-0">
                    <th scope="row" className={`${TD} font-medium ${row.id ? "text-fg" : "italic text-fg-muted"}`}>
                      {categoryLabel(row.id)}
                    </th>
                    {row.counts.map((count, position) => (
                      <td key={review.trend!.days[position]} className={`${TD} text-right tabular-nums ${count === 0 ? "text-fg-subtle" : "text-fg"}`}>
                        {count}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-fg-subtle">Doar zilele care au incidente; zilele fără date nu apar și nu sunt considerate zero.</p>
        </div>
      ) : (
        <p className="text-xs text-fg-subtle">Evoluția pe zile apare când există incidente în cel puțin două zile până la aceasta.</p>
      )}
    </div>
  );
}

function MeasuredCell({ measured }: { measured: Measured }) {
  if (measured.averageMs === null) return <span className="italic text-fg-subtle">nemăsurabil</span>;
  return (
    <span className="tabular-nums text-fg">
      {formatLongDuration(measured.averageMs)} <span className="text-xs text-fg-subtle">(n={measured.sample})</span>
    </span>
  );
}

function DepartmentTable({ review }: { review: ReturnType<typeof buildDailyReview> }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[36rem] text-sm">
        <thead className="border-b border-hairline">
          <tr>
            <th scope="col" className={TH}>Departament</th>
            <th scope="col" className={`${TH} text-right`}>Total</th>
            <th scope="col" className={`${TH} text-right`}>Cu echipă</th>
            <th scope="col" className={`${TH} text-right`}>Rezolvate</th>
            <th scope="col" className={`${TH} text-right`}>Deschise</th>
            <th scope="col" className={TH} title="De la raport până la „În lucru”">Până la intervenție</th>
            <th scope="col" className={TH} title="De la raport până la confirmarea SOSIT a echipei alocate">Până la sosire</th>
            <th scope="col" className={TH}>Până la rezolvare</th>
          </tr>
        </thead>
        <tbody>
          {review.departments.map((row) => (
            <tr key={row.id ?? "none"} className="border-b border-hairline last:border-b-0">
              <th scope="row" className={`${TD} font-medium ${row.id ? "text-fg" : "italic text-fg-muted"}`}>
                {row.id ? departmentLabel(row.id) : "Fără departament (neanalizat)"}
              </th>
              <td className={`${TD} text-right tabular-nums text-fg`}>{row.total}</td>
              <td className={`${TD} text-right tabular-nums text-fg`}>{row.assigned}</td>
              <td className={`${TD} text-right tabular-nums ${row.resolved ? "text-done" : "text-fg-subtle"}`}>{row.resolved}</td>
              <td className={`${TD} text-right tabular-nums ${row.open ? "text-fg" : "text-fg-subtle"}`}>{row.open}</td>
              <td className={TD}>
                <MeasuredCell measured={row.response} />
              </td>
              <td className={TD}>
                <MeasuredCell measured={row.arrival} />
              </td>
              <td className={TD}>
                <MeasuredCell measured={row.resolution} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Insights({ insights, onOpen }: { insights: Insight[]; onOpen: (id: string) => void }) {
  if (insights.length === 0) {
    return <p className="text-sm text-fg-muted">Nicio observație: datele zilei nu arată tipuri recurente, zone cu mai multe incidente, întârzieri sau refuzuri.</p>;
  }
  return (
    <ul className="space-y-2.5">
      {insights.map((insight) => {
        const text = insightText(insight);
        return (
          <li key={`${insight.kind}:${insight.subject ?? ""}`} className={`${surfaceClass("card")} space-y-2 px-3.5 py-3`}>
            <p className="flex items-start gap-2.5">
              <StatusDot tone={INSIGHT_TONE[insight.kind]} className="mt-1.5" />
              <span>
                <span className="block text-sm font-semibold text-fg">{text.title}</span>
                <span className="block text-sm text-fg-muted">{text.detail}</span>
              </span>
            </p>
            <div className="pl-[1.125rem]">
              <IncidentLinks ids={insight.incidentIds} onOpen={onOpen} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function DayTimeline({ review }: { review: ReturnType<typeof buildDailyReview> }) {
  const [group, setGroup] = useState<string>("all");
  const selected = TIMELINE_GROUPS.find((item) => item.id === group);
  const items = selected ? review.timeline.filter((item) => selected.kinds.includes(item.kind)) : review.timeline;

  return (
    <div className="space-y-4">
      <div role="group" aria-label="Tip de eveniment" className="flex flex-wrap gap-1.5">
        <FilterChip label="Toate" count={review.timeline.length} active={group === "all"} onClick={() => setGroup("all")} />
        {TIMELINE_GROUPS.map((item) => {
          const count = review.timeline.filter((entry) => item.kinds.includes(entry.kind)).length;
          if (count === 0) return null;
          return <FilterChip key={item.id} label={item.label} count={count} active={group === item.id} onClick={() => setGroup(item.id)} />;
        })}
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-fg-muted">Niciun eveniment înregistrat în această zi.</p>
      ) : (
        <div className="max-h-[36rem] overflow-y-auto pl-1.5 pr-2">
          <Timeline items={items} referenceDay={review.day} showIncident />
        </div>
      )}
    </div>
  );
}
