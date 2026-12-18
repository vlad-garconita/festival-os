"use client";

import Link from "next/link";
import { useState } from "react";
import { ConfirmButton } from "@/components/director/confirm-button";
import { DirectorGate } from "@/components/director/director-gate";
import { DirectorPanel } from "@/components/director/director-panel";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { FilterChip } from "@/components/ui/filter-chips";
import { StatusDot } from "@/components/ui/status-dot";
import { surfaceClass } from "@/components/ui/surface";
import { useIncidents } from "@/lib/incident-store";
import { SEVERITY_COLOR, SEVERITY_LABEL, STATUS_LABEL, departmentName, formatTime, teamName, zoneName } from "@/lib/labels";
import type { Incident, IncidentStatus, Severity } from "@/lib/types";
import { elapsedSinceReport, formatDuration, isOpen } from "../command-center/metrics";
import { useNow } from "../command-center/use-now";
import { AppShell, SHELL_MAIN } from "@/components/shell/app-shell";

const PRIORITY: Record<Severity, number> = { critica: 0, ridicata: 1, medie: 2, scazuta: 3 };

type SeverityFilter = "toate" | Severity | "neanalizat";

const SEVERITY_FILTERS: { id: SeverityFilter; label: string }[] = [
  { id: "toate", label: "Toate" },
  { id: "critica", label: SEVERITY_LABEL.critica },
  { id: "ridicata", label: SEVERITY_LABEL.ridicata },
  { id: "medie", label: SEVERITY_LABEL.medie },
  { id: "scazuta", label: SEVERITY_LABEL.scazuta },
  { id: "neanalizat", label: "Neanalizate" },
];

type StateFilter = "deschise" | "rezolvate" | "toate";

const STATE_FILTERS: { id: StateFilter; label: string }[] = [
  { id: "deschise", label: "Deschise" },
  { id: "rezolvate", label: "Rezolvate" },
  { id: "toate", label: "Toate" },
];

const inState = (incident: Incident, state: StateFilter) => state === "toate" || isOpen(incident) === (state === "deschise");
const countLabel = (count: number) => (count === 1 ? "1 incident" : count < 20 ? `${count} incidente` : `${count} de incidente`);

/** Statusul: cyan cere acțiunea managerului, verde = rezolvat, restul neutru. */
const STATUS_TONE: Record<IncidentStatus, BadgeTone> = {
  raportat: "neutral",
  analizat: "accent",
  aprobat: "neutral",
  in_lucru: "neutral",
  rezolvat: "done",
};

function matchesFilter(incident: Incident, filter: SeverityFilter): boolean {
  if (filter === "toate") return true;
  if (filter === "neanalizat") return !incident.triage;
  return incident.triage?.severity === filter;
}

function matchesQuery(incident: Incident, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase("ro");
  if (!needle) return true;
  const haystack = [
    incident.triage?.type,
    incident.triage?.summary,
    incident.description,
    zoneName(incident.zoneId),
    incident.triage ? departmentName(incident.triage.departmentId) : null,
    incident.teamId ? teamName(incident.teamId) : null,
  ]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase("ro");
  return haystack.includes(needle);
}

export function IncidentManager() {
  const { incidents } = useIncidents();
  const now = useNow();
  const [filter, setFilter] = useState<SeverityFilter>("toate");
  const [state, setState] = useState<StateFilter>("deschise");
  const [query, setQuery] = useState("");

  const open = incidents.filter(isOpen);
  const listed = incidents
    .filter((incident) => inState(incident, state))
    .sort((a, b) => {
      const first = a.triage ? PRIORITY[a.triage.severity] : -1;
      const second = b.triage ? PRIORITY[b.triage.severity] : -1;
      return Number(isOpen(b)) - Number(isOpen(a)) || first - second;
    });
  const visible = listed.filter((incident) => matchesFilter(incident, filter) && matchesQuery(incident, query));
  const critical = open.filter((incident) => incident.triage?.severity === "critica").length;
  const awaiting = open.filter((incident) => incident.status === "analizat").length;

  return (
    <main className={SHELL_MAIN} data-density="console">
      <div aria-hidden className="ds-backdrop" />
      <AppShell>
      <div className="cc-in mx-auto w-full max-w-5xl space-y-5 pb-6 pt-3 [--cc-i:1]">
        <header className="flex flex-wrap items-end justify-between gap-4 px-1">
          <div>
            <h1 className="font-sign text-4xl font-bold tracking-wide text-fg">Incidente după prioritate</h1>
            <p className="mt-2 text-fg-muted">AI-ul recomandă, managerul aprobă. La cele grave și critice, echipa pleacă imediat.</p>
          </div>
          <dl className="flex gap-2 text-sm">
            <Stat label="Deschise" value={open.length} />
            <Stat label="Critice" value={critical} tone={critical > 0 ? "text-critical" : undefined} />
            <Stat label="Așteaptă aprobare" value={awaiting} tone={awaiting > 0 ? "text-accent" : undefined} />
          </dl>
        </header>

        <section aria-label="Caută și filtrează" className={`${surfaceClass("panel")} space-y-3 p-4`}>
          <Input
            label="Caută"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tip, zonă, departament, echipă sau descriere"
          />
          <div role="group" aria-label="Filtrează după stare" className="flex flex-wrap gap-1.5">
            {STATE_FILTERS.map((item) => (
              <FilterChip
                key={item.id}
                label={item.label}
                count={incidents.filter((incident) => inState(incident, item.id)).length}
                active={item.id === state}
                onClick={() => setState(item.id)}
              />
            ))}
          </div>
          <div role="group" aria-label="Filtrează după severitate" className="flex flex-wrap gap-1.5">
            {SEVERITY_FILTERS.map((item) => (
              <FilterChip
                key={item.id}
                label={item.label}
                count={listed.filter((incident) => matchesFilter(incident, item.id)).length}
                active={item.id === filter}
                onClick={() => setFilter(item.id)}
              />
            ))}
          </div>
        </section>

        <BulkActions incidents={visible} />

        {listed.length === 0 ? (
          <p className={`${surfaceClass("panel")} p-5 text-fg`}>{state === "deschise" ? "Niciun incident deschis." : state === "rezolvate" ? "Niciun incident rezolvat." : "Niciun incident."}</p>
        ) : visible.length === 0 ? (
          <p className={`${surfaceClass("panel")} p-5 text-fg-muted`}>Niciun incident nu corespunde căutării și filtrelor.</p>
        ) : (
          <ul aria-label="Incidente" className="space-y-3">
            {visible.map((incident) => (
              <IncidentCard key={incident.id} incident={incident} now={now} />
            ))}
          </ul>
        )}
      </div>
      </AppShell>
    </main>
  );
}

/** Directorul închide sau șterge dintr-odată ce vede în listă. Ce nu trece de filtre rămâne neatins. */
function BulkActions({ incidents }: { incidents: Incident[] }) {
  const { directorDelete, directorSave } = useIncidents();
  const [open, setOpen] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const closable = incidents.filter(isOpen);

  if (!open) {
    return (
      <div className="px-1">
        <Button variant="secondary" size="sm" onClick={() => setOpen(true)} aria-expanded={false}>
          Gestionează toate incidentele
        </Button>
      </div>
    );
  }

  async function closeAll() {
    let closed = 0;
    for (const incident of closable) {
      const { description, zoneId, triage, teamId } = incident;
      if (await directorSave(incident, { description, zoneId, triage, teamId, status: "rezolvat" })) closed += 1;
    }
    setResult(closed === closable.length ? `Am închis ${countLabel(closed)}.` : `Am închis ${closed} din ${closable.length}. Restul s-au schimbat între timp sau nu s-au putut salva.`);
  }

  async function deleteAll() {
    const count = incidents.length;
    setResult((await directorDelete(incidents.map((incident) => incident.id))) ? `Am șters ${countLabel(count)}.` : "Ștergerea nu a reușit. Încearcă din nou.");
  }

  return (
    <section aria-label="Acțiunile directorului" className={`${surfaceClass("panel", "accent")} space-y-3 p-4`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-semibold text-fg">Acțiunile directorului</h2>
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)} aria-expanded>
          Închide
        </Button>
      </div>
      <DirectorGate>
        <p className="text-sm text-fg-muted">Se aplică doar la ce vezi în lista de mai jos, după filtre și căutare: {countLabel(incidents.length)}.</p>
        <div className="flex flex-wrap gap-2">
          <ConfirmButton
            variant="secondary"
            label={`Închide ca rezolvate (${closable.length})`}
            question={`Marchezi ca rezolvate ${countLabel(closable.length)}? Echipele trimise acolo devin libere.`}
            confirm="Închide-le"
            disabled={closable.length === 0}
            onConfirm={closeAll}
          />
          <ConfirmButton
            label={`Șterge (${incidents.length})`}
            question={`Ștergi definitiv ${countLabel(incidents.length)}, cu tot istoricul lor? Nu se poate anula.`}
            confirm="Șterge definitiv"
            disabled={incidents.length === 0}
            onConfirm={deleteAll}
          />
        </div>
        {result && (
          <p role="status" className="text-sm text-fg">
            {result}
          </p>
        )}
      </DirectorGate>
    </section>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className={`${surfaceClass("card")} min-w-24 px-3 py-2`}>
      <dt className="text-[12px] font-semibold uppercase tracking-[0.12em] text-fg-muted">{label}</dt>
      <dd className={`font-sign text-2xl font-bold leading-tight tabular-nums ${tone ?? "text-fg"}`}>{value}</dd>
    </div>
  );
}

function IncidentCard({ incident, now }: { incident: Incident; now: number | null }) {
  const { triage } = incident;
  const reported = incident.history.find((entry) => entry.status === "raportat")?.at;
  const elapsed = now ? elapsedSinceReport(incident, now) : null;
  const barColor = triage ? SEVERITY_COLOR[triage.severity] : "var(--color-low)";
  const fromAI = triage ? triage.source !== "manual" : false;

  return (
    <li
      className={`${surfaceClass("card")} relative grid gap-x-6 gap-y-4 overflow-hidden py-4 pl-5 pr-4 sm:grid-cols-[minmax(0,1fr)_13rem] sm:py-5`}
    >
      <span
        aria-hidden
        className="absolute inset-y-3 left-0 w-[3px] rounded-r-full"
        style={{ background: barColor, boxShadow: `0 0 12px ${barColor}` }}
      />
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <h2 className="text-lg font-semibold text-fg">{triage?.type ?? "Incident nou"}</h2>
          <Badge tone={STATUS_TONE[incident.status]}>{STATUS_LABEL[incident.status]}</Badge>
        </div>
        <p className="mt-1 flex flex-wrap gap-x-2 text-sm text-fg-muted">
          <span>{zoneName(incident.zoneId)}</span>
          {reported && (
            <span className="tabular-nums text-fg-subtle">
              · raportat la {formatTime(reported)}
              {elapsed !== null && `, acum ${formatDuration(elapsed)}`}
            </span>
          )}
        </p>
        <p className="mt-3 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.12em]">
          {triage ? (
            fromAI ? (
              <>
                <StatusDot tone="ai" />
                <span className="text-ai-text">Rezumat AI</span>
              </>
            ) : (
              <>
                <StatusDot tone="accent" />
                <span className="text-fg-muted">Analiza managerului</span>
              </>
            )
          ) : (
            <>
              <StatusDot tone="low" />
              <span className="text-fg-muted">Raport din teren</span>
            </>
          )}
        </p>
        <p className="mt-1 leading-relaxed text-fg">{triage?.summary ?? incident.description}</p>
      </div>

      <div className="flex flex-col gap-3 border-t border-hairline pt-3 text-sm sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-1 sm:gap-2">
          {triage && (
            <>
              <div className="col-span-2 sm:col-span-1">
                <dt className="sr-only">Severitate</dt>
                <dd className="font-semibold" style={{ color: SEVERITY_COLOR[triage.severity] }}>
                  Severitate {SEVERITY_LABEL[triage.severity].toLowerCase()}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-fg-subtle">Departament</dt>
                <dd className="font-medium text-fg">{departmentName(triage.departmentId)}</dd>
              </div>
            </>
          )}
          {incident.teamId && (
            <div>
              <dt className="text-xs text-fg-subtle">Echipa</dt>
              <dd className="font-medium text-fg">{teamName(incident.teamId)}</dd>
            </div>
          )}
        </dl>
        {incident.status === "analizat" && (
          <Link
            href="/command-center"
            className="inline-flex min-h-9 items-center justify-center rounded-[var(--radius-control)] py-1.5 text-center leading-snug border border-accent/50 bg-accent/10 px-3 text-sm font-semibold text-accent-strong transition-colors duration-200 hover:bg-accent/20"
          >
            Decide în centrul de comandă
          </Link>
        )}
      </div>
      <div className="sm:col-span-2">
        <DirectorPanel incident={incident} />
      </div>
    </li>
  );
}
