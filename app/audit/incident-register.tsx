"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { FilterChip } from "@/components/ui/filter-chips";
import { SelectField } from "@/components/ui/select-field";
import { StatusDot } from "@/components/ui/status-dot";
import { surfaceClass } from "@/components/ui/surface";
import { SEVERITY_COLOR, SEVERITY_LABEL, STATUS_LABEL, teamName, zoneName } from "@/lib/labels";
import { METERS_PER_UNIT } from "@/lib/geo";
import { ZONES } from "@/lib/mock-data";
import type { IncidentStatus } from "@/lib/types";
import { parseTime } from "../command-center/metrics";
import {
  CATEGORY_LABEL,
  DEPARTMENT_OPTIONS,
  KIND_TONE,
  UNAVAILABLE,
  answerLabel,
  categoryLabel,
  departmentLabel,
  formatClock,
  formatDateTime,
  formatDayShort,
  formatLongDuration,
  itemDetails,
  itemTitle,
  shortId,
  sourceLabel,
} from "./history-format";
import { HistoryMap } from "./history-map";
import {
  CATEGORIES,
  EMPTY_FILTERS,
  SEVERITY_ORDER,
  dayKeyOf,
  mapLocation,
  matchesFilters,
  type DayKey,
  type HistoryRecord,
  type RegisterFilters,
  type TimelineItem,
} from "./history-model";

export interface FocusRequest {
  id: string;
  seq: number;
}

const PAGE = 40;
const STATUSES: IncidentStatus[] = ["raportat", "analizat", "aprobat", "in_lucru", "rezolvat"];

const STATUS_TONE: Record<IncidentStatus, BadgeTone> = {
  raportat: "neutral",
  analizat: "accent",
  aprobat: "secondary",
  in_lucru: "secondary",
  rezolvat: "done",
};

const ZONE_IDS = new Set(ZONES.map((zone) => zone.id));

interface IncidentRegisterProps {
  records: HistoryRecord[];
  days: DayKey[];
  focus: FocusRequest | null;
}

export function IncidentRegister({ records, days, focus }: IncidentRegisterProps) {
  const [filters, setFilters] = useState<RegisterFilters>(EMPTY_FILTERS);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [limit, setLimit] = useState(PAGE);
  const [handledSeq, setHandledSeq] = useState<number | null>(null);
  // incidentul selectat: harta îl urmărește, rândul lui e evidențiat
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // pe ecrane înguste harta se deschide la cerere; pe ecrane late stă mereu în dreapta
  const [mapOpen, setMapOpen] = useState(false);
  const [scrollTo, setScrollTo] = useState<{ target: "record" | "map"; id: string; seq: number } | null>(null);
  const mapRef = useRef<HTMLDivElement>(null);

  // Deschiderea unui incident din Raportul zilnic: filtrăm după ID și îl desfacem.
  if (focus && focus.seq !== handledSeq) {
    setHandledSeq(focus.seq);
    setFilters({ ...EMPTY_FILTERS, query: focus.id });
    setExpanded(new Set([focus.id]));
    setSelectedId(focus.id);
    setScrollTo({ target: "record", id: focus.id, seq: focus.seq });
  }

  useEffect(() => {
    if (!scrollTo) return;
    const element = scrollTo.target === "map" ? mapRef.current : document.getElementById(`record-${scrollTo.id}`);
    element?.scrollIntoView({ block: scrollTo.target === "map" ? "nearest" : "start", behavior: "smooth" });
  }, [scrollTo]);

  const visible = useMemo(() => records.filter((record) => matchesFilters(record, filters)), [records, filters]);
  const withoutSeverity = useMemo(
    () => records.filter((record) => matchesFilters(record, { ...filters, severity: "all" })),
    [records, filters],
  );
  const active = JSON.stringify(filters) !== JSON.stringify(EMPTY_FILTERS);

  function update(patch: Partial<RegisterFilters>) {
    setFilters((current) => ({ ...current, ...patch }));
    setLimit(PAGE);
  }

  function toggle(id: string) {
    const opening = !expanded.has(id);
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    // deschiderea unui rând mută harta la incident
    if (opening) setSelectedId(id);
  }

  function nextSeq() {
    return (scrollTo?.seq ?? 0) + 1;
  }

  /** Marcaj apăsat pe hartă: deschidem fișa incidentului în listă, fără să schimbăm filtrele. */
  function selectFromMap(id: string) {
    setSelectedId(id);
    setExpanded((current) => new Set(current).add(id));
    const index = visible.findIndex((record) => record.incident.id === id);
    if (index >= limit) setLimit(Math.ceil((index + 1) / PAGE) * PAGE);
    setScrollTo({ target: "record", id, seq: nextSeq() });
  }

  /** „Localizează pe hartă” din fișă. */
  function locate(id: string) {
    setSelectedId(id);
    setMapOpen(true);
    setScrollTo({ target: "map", id, seq: nextSeq() });
  }

  const oldest = days.at(-1) ?? "";
  const newest = days[0] ?? "";

  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_30rem]">
      <div className="xl:hidden">
        <Button variant="secondary" size="sm" aria-expanded={mapOpen} aria-controls="history-map" onClick={() => setMapOpen((value) => !value)}>
          {mapOpen ? "Ascunde harta" : "Arată harta"}
        </Button>
      </div>

      <div
        id="history-map"
        ref={mapRef}
        className={`${mapOpen ? "block" : "hidden"} h-[min(42rem,88dvh)] scroll-mt-4 md:h-[36rem] xl:sticky xl:top-4 xl:col-start-2 xl:row-start-1 xl:block xl:h-[calc(100dvh-2rem)]`}
      >
        <HistoryMap
          title="Harta incidentelor din listă"
          records={visible}
          selectedId={selectedId}
          onSelect={selectFromMap}
          className="h-full"
        />
      </div>

      <div className="min-w-0 space-y-4 xl:col-start-1 xl:row-start-1">
      <section aria-label="Caută și filtrează" className={`${surfaceClass("panel")} space-y-4 p-4`}>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <Input
            label="ID incident"
            type="search"
            value={filters.query}
            onChange={(event) => update({ query: event.target.value })}
            placeholder="ex. INC-104 sau 2c4adb7b"
            spellCheck={false}
            className="font-mono"
          />
          <Input
            label="De la data"
            type="date"
            value={filters.from}
            min={oldest}
            max={filters.to || newest}
            onChange={(event) => update({ from: event.target.value })}
          />
          <Input
            label="Până la data"
            type="date"
            value={filters.to}
            min={filters.from || oldest}
            max={newest}
            onChange={(event) => update({ to: event.target.value })}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <SelectField appearance="glass" label="Categorie principală" value={filters.category} onChange={(value) => update({ category: value as RegisterFilters["category"] })}>
            <option value="all">Toate categoriile</option>
            {CATEGORIES.map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
            <option value="none">Neclasificat</option>
          </SelectField>
          <SelectField appearance="glass" label="Departament responsabil" value={filters.department} onChange={(value) => update({ department: value as RegisterFilters["department"] })}>
            <option value="all">Toate departamentele</option>
            {DEPARTMENT_OPTIONS.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
            <option value="none">Fără departament (neanalizat)</option>
          </SelectField>
          <SelectField appearance="glass" label="Status" value={filters.status} onChange={(value) => update({ status: value as RegisterFilters["status"] })}>
            <option value="all">Toate statusurile</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABEL[status]}
              </option>
            ))}
          </SelectField>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-fg-muted">Severitate</span>
          <div role="group" aria-label="Severitate" className="flex flex-wrap gap-1.5">
            {(["all", ...SEVERITY_ORDER, "none"] as const).map((id) => (
              <FilterChip
                key={id}
                label={id === "all" ? "Toate" : id === "none" ? "Neanalizat" : SEVERITY_LABEL[id]}
                count={id === "all" ? withoutSeverity.length : withoutSeverity.filter((record) => (id === "none" ? record.severity === null : record.severity === id)).length}
                active={filters.severity === id}
                onClick={() => update({ severity: id })}
              />
            ))}
          </div>
        </div>
        <p className="text-xs leading-relaxed text-fg-subtle">
          Categoria principală este cea aleasă de raportor în aplicația de teren; nu este validată de AI sau de manager.
          Subcategoria nu există încă în date. Departamentul vine din analiza incidentului și e independent de categorie.
        </p>
      </section>

      <div className="flex items-center justify-between gap-3 px-1">
        <p role="status" className="text-sm text-fg-muted">
          <span className="font-semibold tabular-nums text-fg">{visible.length}</span>{" "}
          {visible.length === 1 ? "incident" : "incidente"}
          {active && ` din ${records.length}`}
        </p>
        {active && (
          <Button variant="ghost" size="sm" onClick={() => update(EMPTY_FILTERS)}>
            Resetează filtrele
          </Button>
        )}
      </div>

      {records.length === 0 ? (
        <p className={`${surfaceClass("panel")} p-5 text-fg`}>Nu există încă incidente înregistrate.</p>
      ) : visible.length === 0 ? (
        <p className={`${surfaceClass("panel")} p-5 text-fg-muted`}>Niciun incident nu corespunde filtrelor.</p>
      ) : (
        <ul aria-label="Registrul incidentelor" className="space-y-2">
          {visible.slice(0, limit).map((record) => (
            <RecordRow
              key={record.incident.id}
              record={record}
              open={expanded.has(record.incident.id)}
              selected={record.incident.id === selectedId}
              onToggle={() => toggle(record.incident.id)}
              onLocate={() => locate(record.incident.id)}
            />
          ))}
        </ul>
      )}

      {visible.length > limit && (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={() => setLimit((value) => value + PAGE)}>
            Arată încă {Math.min(PAGE, visible.length - limit)} din {visible.length - limit}
          </Button>
        </div>
      )}
      </div>
    </div>
  );
}

interface RecordRowProps {
  record: HistoryRecord;
  open: boolean;
  selected: boolean;
  onToggle: () => void;
  onLocate: () => void;
}

function RecordRow({ record, open, selected, onToggle, onLocate }: RecordRowProps) {
  const { incident } = record;
  const color = record.severity ? SEVERITY_COLOR[record.severity] : "var(--color-low)";
  const panelId = `record-panel-${incident.id}`;

  return (
    <li
      id={`record-${incident.id}`}
      aria-current={selected ? "true" : undefined}
      className={`${surfaceClass("card")} relative scroll-mt-4 overflow-hidden ${selected ? "shadow-[inset_0_0_0_1px_rgb(57_230_255/0.55)]" : ""}`}
    >
      <span aria-hidden className="absolute inset-y-3 left-0 w-[3px] rounded-r-full" style={{ background: color, boxShadow: `0 0 12px ${color}` }} />
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        className="grid w-full gap-x-5 gap-y-1.5 py-3.5 pl-5 pr-4 text-left transition-colors duration-200 hover:bg-white/[0.03] lg:grid-cols-[6.5rem_minmax(0,1fr)_10rem_11rem_10.5rem_1rem] lg:items-center xl:grid-cols-[5.5rem_minmax(0,1fr)_9.75rem_9.5rem_10.5rem_1rem] xl:gap-x-4"
      >
        <span className="font-mono text-xs text-fg-muted" title={incident.id}>
          {shortId(incident.id)}
        </span>
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-2">
            <span className="line-clamp-2 break-words font-semibold leading-snug text-fg" title={incident.triage?.type ?? undefined}>
              {incident.triage?.type ?? "Neanalizat"}
            </span>
            {record.demo && <Badge tone="high">Demo</Badge>}
          </span>
          <span className="mt-0.5 block truncate text-sm text-fg-muted">{zoneName(incident.zoneId)}</span>
        </span>
        <span className="whitespace-nowrap text-sm tabular-nums text-fg-muted">{formatDateTime(record.reportedAt)}</span>
        <span className="min-w-0 text-sm">
          <span className="block truncate text-fg" title="Departament responsabil">
            {departmentLabel(record.departmentId)}
          </span>
          <span className="block truncate text-xs text-fg-subtle" title="Categorie principală (aleasă de raportor)">
            Categorie: {categoryLabel(record.category.id)}
          </span>
        </span>
        <span className="flex items-center gap-2 whitespace-nowrap">
          <Badge tone={STATUS_TONE[incident.status]}>{STATUS_LABEL[incident.status]}</Badge>
        </span>
        <span aria-hidden className={`hidden text-fg-subtle transition-transform duration-200 lg:block ${open ? "rotate-90" : ""}`}>
          ›
        </span>
      </button>
      {open && (
        <div id={panelId} className="border-t border-hairline px-5 py-5">
          <RecordDetail record={record} onLocate={onLocate} />
        </div>
      )}
    </li>
  );
}

// ---------------------------------------------------------------------------
// Fișa incidentului
// ---------------------------------------------------------------------------

function Field({ label, children, note }: { label: string; children: ReactNode; note?: string | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-fg-subtle">{label}</dt>
      <dd className="mt-1 text-sm text-fg">{children}</dd>
      {note && <dd className="mt-0.5 text-xs leading-snug text-fg-subtle">{note}</dd>}
    </div>
  );
}

function Missing({ children = UNAVAILABLE }: { children?: ReactNode }) {
  return <span className="text-fg-muted italic">{children}</span>;
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h3 className="text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-fg-muted">{children}</h3>;
}

export function RecordDetail({ record, onLocate }: { record: HistoryRecord; onLocate?: () => void }) {
  const { incident, category } = record;
  const location = mapLocation(incident, ZONE_IDS);
  const resolution = [...record.timeline].reverse().find((item) => item.kind === "resolution");
  const pings = record.timeline.filter((item) => item.kind === "ping");
  const acks = record.timeline.filter((item) => item.kind === "ack");
  const responses = record.timeline.filter((item) => item.kind === "response");
  const assigned = record.interventions.find((item) => item.role === "assigned");
  const reinforcements = record.interventions.filter((item) => item.role === "reinforcement");

  return (
    <div className="space-y-6">
      <section aria-label="Fișa incidentului" className="space-y-3">
        <SectionTitle>Fișa incidentului</SectionTitle>
        <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="ID incident">
            <span className="break-all font-mono text-xs">{incident.id}</span>
          </Field>
          <Field
            label="Categorie principală"
            note={
              category.id
                ? `Aleasă de raportor: „${category.reporterLabel}”`
                : category.reporterLabel
                  ? `Raportorul a ales „${category.reporterLabel}”, fără echivalent în clasificare`
                  : "Raportul nu are categorie"
            }
          >
            {category.id ? CATEGORY_LABEL[category.id] : <Missing>Neclasificat</Missing>}
          </Field>
          <Field label="Subcategorie" note="Datele actuale nu au un câmp pentru subcategorie">
            <Missing />
          </Field>
          <Field label="Departament responsabil" note={record.departmentId ? (incident.triage?.source === "manual" ? "Din analiza managerului" : "Din analiza AI") : "Incidentul nu a fost analizat"}>
            {record.departmentId ? departmentLabel(record.departmentId) : <Missing />}
          </Field>
          <Field
            label="Locație pe hartă"
            note={
              location.kind === "exact"
                ? `Pin exact pus de raportor · x ${Math.round(location.x * METERS_PER_UNIT)} m, y ${Math.round(location.y * METERS_PER_UNIT)} m · zone_id: ${location.zoneId}`
                : location.kind === "zone"
                  ? `Aproximativă: raportul nu are pin, se știe doar zona · zone_id: ${location.zoneId}`
                  : `zone_id „${location.zoneId}” nu există în planul curent`
            }
          >
            {location.kind === "unknown_zone" ? <Missing /> : zoneName(location.zoneId)}
          </Field>
          <Field label="Severitate">
            {record.severity ? (
              <span className="font-semibold" style={{ color: SEVERITY_COLOR[record.severity] }}>
                {SEVERITY_LABEL[record.severity]}
              </span>
            ) : (
              <Missing>Neanalizat</Missing>
            )}
          </Field>
          <Field label="Status curent / final">
            <Badge tone={STATUS_TONE[incident.status]}>{STATUS_LABEL[incident.status]}</Badge>
          </Field>
          <Field label="Raportat de">{incident.reportedBy || <Missing />}</Field>
          <Field label="Raportat la">{record.reportedAt !== null ? <span className="tabular-nums">{formatDateTime(record.reportedAt)}</span> : <Missing />}</Field>
          <Field label="Rezolvat la" note={record.resolved && record.resolvedAt === null ? "Statusul e „rezolvat”, dar ora lipsește din istoric" : null}>
            {record.resolvedAt !== null ? (
              <span className="tabular-nums text-done">{formatDateTime(record.resolvedAt)}</span>
            ) : record.resolved ? (
              <Missing />
            ) : (
              <Missing>Nerezolvat</Missing>
            )}
          </Field>
          <Field label="Până la intervenție" note="De la raport până la „În lucru”">
            <Duration ms={record.responseMs} />
          </Field>
          <Field
            label="Până la sosirea echipei"
            note={record.arrivedAt === null ? "Echipa alocată nu a confirmat „Am ajuns” (SOSIT)" : "De la raport până la confirmarea SOSIT a echipei alocate"}
          >
            <Duration ms={record.arrivalMs} />
          </Field>
          <Field label="Drumul echipei" note="De la trimiterea echipei (aprobat) până la SOSIT">
            <Duration ms={record.travelMs} />
          </Field>
          <Field label="Până la rezolvare">
            <Duration ms={record.resolutionMs} />
          </Field>
          <Field label="Decizia managerului" note="De la analiză până la aprobarea echipei">
            <Duration ms={record.decisionMs} />
          </Field>
          <Field label="Până la trimiterea echipei">
            <Duration ms={record.dispatchMs} />
          </Field>
        </dl>
        {onLocate && location.kind !== "unknown_zone" && (
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Button variant="secondary" size="sm" onClick={onLocate}>
              Localizează pe hartă
            </Button>
            {record.resolved && (
              <span className="text-xs text-fg-subtle">Incident rezolvat: harta afișează deocamdată doar incidentele nerezolvate.</span>
            )}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section aria-label="Raport și analiză" className="space-y-3">
          <SectionTitle>Raport și analiză</SectionTitle>
          <p className="text-sm leading-relaxed text-fg">{incident.description}</p>
          {incident.triage ? (
            <div className={`${surfaceClass("card", incident.triage.source === "ai" ? "ai" : null)} space-y-2 p-3 text-sm`}>
              <p className="flex items-center gap-2 text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-fg-muted">
                <StatusDot tone={incident.triage.source === "manual" ? "accent" : "ai"} />
                {incident.triage.source === "manual" ? "Analiza managerului" : incident.triage.source === "demo" ? "Analiză demo" : "Analiza AI"}
              </p>
              <p className="leading-relaxed text-fg">{incident.triage.summary}</p>
              {incident.triage.actions.length > 0 && (
                <ul className="list-disc space-y-0.5 pl-5 text-fg-muted">
                  {incident.triage.actions.map((action) => (
                    <li key={action}>{action}</li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <p className="text-sm">
              <Missing>Fără analiză</Missing>
            </p>
          )}
        </section>

        <section aria-label="Intervenție" className="space-y-3">
          <SectionTitle>Intervenție</SectionTitle>
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            <Field label="Echipa alocată">{incident.teamId ? teamName(incident.teamId) : <Missing>Nicio echipă alocată</Missing>}</Field>
            <Field label="Intervenția a început">
              {assigned?.startedAt != null ? (
                <span className="tabular-nums">{formatDateTime(assigned.startedAt)}</span>
              ) : assigned ? (
                <Missing>Ora lipsește</Missing>
              ) : (
                <Missing>Nu a început</Missing>
              )}
            </Field>
            <Field label="Echipa a ajuns" note="Confirmarea „Am ajuns” (SOSIT) din Field App">
              {assigned?.arrivedAt != null ? (
                <span className="tabular-nums">{formatDateTime(assigned.arrivedAt)}</span>
              ) : (
                <Missing>Neconfirmat</Missing>
              )}
            </Field>
            <Field label="Întăriri preluate">
              {reinforcements.length ? reinforcements.map((item) => teamName(item.teamId)).join(", ") : <Missing>Niciuna</Missing>}
            </Field>
            <Field label="Notificări">
              {pings.length ? (
                <>
                  {pings.length} trimise · {acks.length} confirmări de livrare
                </>
              ) : (
                <Missing>Niciuna în jurnal</Missing>
              )}
            </Field>
            <Field label="Răspunsurile echipelor">
              {responses.length ? (
                responses.map((item) => `${item.teamId ? teamName(item.teamId) : (item.actor ?? "Echipă")}: ${answerLabel(item.answer)}`).join(" · ")
              ) : (
                <Missing>Niciunul</Missing>
              )}
            </Field>
            <Field
              label="Rezultatul intervenției"
              note={resolution ? `Marcat „rezolvat” de ${resolution.actor ?? "autor necunoscut"}` : null}
            >
              <Missing>Nedocumentat: datele nu au un câmp pentru rezultat</Missing>
            </Field>
          </dl>
        </section>
      </div>

      <section aria-label="Cronologie completă" className="space-y-3">
        <SectionTitle>Cronologie completă · {record.timeline.length} pași</SectionTitle>
        {record.timeline.length === 0 ? (
          <p className="text-sm">
            <Missing>Nicio înregistrare în istoric sau în jurnal</Missing>
          </p>
        ) : (
          <Timeline items={record.timeline} referenceDay={record.reportDay} />
        )}
      </section>
    </div>
  );
}

function Duration({ ms }: { ms: number | null }) {
  return ms === null ? <Missing>Nemăsurabil</Missing> : <span className="tabular-nums">{formatLongDuration(ms)}</span>;
}

/** Cronologie verticală. Data apare doar când pasul e în altă zi decât `referenceDay`. */
export function Timeline({ items, referenceDay, showIncident = false }: { items: TimelineItem[]; referenceDay: DayKey | null; showIncident?: boolean }) {
  return (
    <ol className="relative space-y-0 border-l border-hairline-strong pl-0">
      {items.map((item) => {
        const day = dayKeyOf(item.ms);
        const otherDay = day !== null && day !== referenceDay;
        const details = itemDetails(item);
        return (
          <li key={item.key} className="relative grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-4 py-2 pl-4 sm:grid-cols-[6.5rem_minmax(0,1fr)]">
            <span aria-hidden className="absolute -left-[5px] top-[0.85rem]">
              <StatusDot tone={KIND_TONE[item.kind]} />
            </span>
            <span className="pt-px text-xs tabular-nums text-fg-subtle">
              {otherDay && <span className="block text-fg-muted">{formatDayShort(day)}</span>}
              {item.ms === null ? <span className="italic">oră lipsă</span> : formatClock(item.ms)}
            </span>
            <div className="min-w-0 text-sm">
              <p className="flex flex-wrap items-baseline gap-x-2">
                <span className={`font-semibold ${item.kind === "resolution" ? "text-done" : item.kind === "ai_failure" ? "text-high" : item.kind === "ai_analysis" ? "text-ai-text" : "text-fg"}`}>
                  {itemTitle(item)}
                </span>
                {showIncident && <span className="font-mono text-xs text-fg-subtle">{shortId(item.incidentId)}</span>}
                <span className="text-fg-muted">{item.actor ?? "autor necunoscut"}</span>
              </p>
              {details.length > 0 && <p className="text-xs text-fg-muted">{details.join(" · ")}</p>}
              {item.text && <p className="mt-0.5 leading-relaxed text-fg-muted">{item.text}</p>}
              {item.reasons.length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-fg-muted">
                  {item.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              )}
              <p className="mt-0.5 text-[0.6875rem] text-fg-subtle">
                sursa: {sourceLabel(item)}
                {item.eventAt && item.eventAt !== item.at && ` · în jurnal la ${formatClock(parseTime(item.eventAt))}`}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
