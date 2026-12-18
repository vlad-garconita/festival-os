"use client";

import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { FilterChip } from "@/components/ui/filter-chips";
import { StatusDot } from "@/components/ui/status-dot";
import { surfaceClass } from "@/components/ui/surface";
import { useOpsEvents } from "@/lib/field/events";
import { useIncidents } from "@/lib/incident-store";
import { DailyReview } from "./daily-review";
import { availableDays, buildHistory } from "./history-model";
import { IncidentRegister, type FocusRequest } from "./incident-register";
import { useAuditAccess } from "./intel/access";
import { IntelCenter } from "./intel/intel-center";
import { AppShell, SHELL_MAIN } from "@/components/shell/app-shell";

type Tab = "register" | "daily" | "intel";

const TABS: { id: Tab; label: string; hint: string }[] = [
  { id: "register", label: "Registru", hint: "Toate incidentele, cu filtre și cronologie completă" },
  { id: "daily", label: "Raport zilnic", hint: "Daily Review pentru o zi aleasă" },
  { id: "intel", label: "Operational Intelligence", hint: "KPI, grafice, echipe, hartă de risc, cronologie, AI, export PDF și Excel" },
];

/**
 * Istoricul operațional. Singurele surse: `useIncidents()` (tabela incidents) și `useOpsEvents()`
 * (tabela incident_events). Fără Supabase, store-ul folosește datele demo locale, deci aici nu arătăm nimic.
 */
export function History() {
  // `loading`: prima încărcare nu s-a terminat. `online`: ultima încărcare din Supabase a reușit și
  // browserul e conectat (store-ul îl pune pe false la eroare de încărcare sau offline).
  const { incidents, loading, live, online } = useIncidents();
  const { log: events, mode } = useOpsEvents();
  const [tab, setTab] = useState<Tab>("register");
  const [includeDemo, setIncludeDemo] = useState(false);
  const [focus, setFocus] = useState<FocusRequest | null>(null);

  const data = useMemo(() => (live ? buildHistory(incidents, events) : null), [live, incidents, events]);
  const demoCount = data?.records.filter((record) => record.demo).length ?? 0;
  const records = useMemo(
    () => (data ? (includeDemo ? data.records : data.records.filter((record) => !record.demo)) : []),
    [data, includeDemo],
  );
  const days = useMemo(() => availableDays(records), [records]);
  const access = useAuditAccess();

  function openIncident(id: string) {
    setFocus((current) => ({ id, seq: (current?.seq ?? 0) + 1 }));
    setTab("register");
  }

  return (
    <main className={SHELL_MAIN} data-density="console">
      <div aria-hidden className="ds-backdrop" />
      <AppShell>
      <div className={`cc-in mx-auto w-full space-y-5 pb-6 pt-3 [--cc-i:1] ${tab === "daily" ? "max-w-6xl" : "max-w-[96rem]"}`}>
        <header className="flex flex-wrap items-end justify-between gap-4 px-1">
          <div>
            <h1 className="font-sign text-4xl font-bold tracking-wide text-fg">Istoric operațional</h1>
            <p className="mt-2 max-w-2xl text-fg-muted">
              Fiecare incident, cu analizele, deciziile, notificările și intervențiile lui, din datele înregistrate.
            </p>
          </div>
          {/* Fără date și cu încărcarea eșuată, numărul real e necunoscut: nu afișăm „0 incidente”. */}
          {data && !loading && !(!online && incidents.length === 0) && (
            <SourceStatus incidents={records.length} events={events.length} mode={mode} />
          )}
        </header>

        {access.status === "checking" ? null : access.status === "denied" ? (
          <p role="alert" className={`${surfaceClass("panel")} p-5 leading-relaxed text-fg`}>
            Audit-ul conține rapoarte administrative și e disponibil doar directorului operațional și managerilor. Ești conectat în Field App ca
            șef de echipă sau personal pe acest dispozitiv.
          </p>
        ) : !live ? (
          <p role="status" className={`${surfaceClass("panel")} p-5 leading-relaxed text-fg`}>
            Istoricul folosește doar înregistrările din Supabase. Aplicația rulează acum cu date locale de demonstrație,
            care nu sunt folosite aici. Configurează conexiunea la Supabase ca să vezi istoricul.
          </p>
        ) : loading ? (
          <p role="status" className={`${surfaceClass("panel")} p-5 text-fg-muted`}>
            Se încarcă istoricul.
          </p>
        ) : !online && incidents.length === 0 ? (
          <div role="alert" className={`${surfaceClass("panel")} space-y-2 p-5 leading-relaxed`}>
            <p className="flex items-center gap-2 font-semibold text-fg">
              <StatusDot tone="critical" />
              Istoricul nu a putut fi încărcat din Supabase.
            </p>
            <p className="text-fg-muted">
              Conexiunea lipsește sau cererea către baza de date a eșuat, deci nu se știe dacă există incidente. Nu se afișează
              date demo în locul lor. Verifică conexiunea și reîncarcă pagina.
            </p>
          </div>
        ) : incidents.length === 0 ? (
          <p role="status" className={`${surfaceClass("panel")} p-5 leading-relaxed text-fg`}>
            Istoricul s-a încărcat din Supabase: nu există încă niciun incident înregistrat.
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="tablist" aria-label="Secțiuni istoric" className={`${surfaceClass("card")} inline-flex gap-1 p-1`}>
                {TABS.map((item) => (
                  <button
                    key={item.id}
                    id={`history-tab-${item.id}`}
                    type="button"
                    role="tab"
                    aria-selected={tab === item.id}
                    aria-controls={`history-panel-${item.id}`}
                    title={item.hint}
                    onClick={() => setTab(item.id)}
                    className={`rounded-[calc(var(--radius-control)-2px)] px-4 py-2 text-sm font-semibold transition-colors duration-200 ${
                      tab === item.id ? "bg-accent/15 text-accent-strong shadow-[inset_0_0_0_1px_rgb(57_230_255/0.45)]" : "text-fg-muted hover:text-fg"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              {demoCount > 0 && (
                <FilterChip
                  label="Include înregistrările demo (seed)"
                  count={demoCount}
                  active={includeDemo}
                  onClick={() => setIncludeDemo((value) => !value)}
                />
              )}
            </div>

            <DataNotes
              stale={!online}
              mode={mode}
              orphanEvents={data?.orphanEvents ?? 0}
              duplicateEvents={data?.duplicateEvents ?? 0}
              includeDemo={includeDemo && demoCount > 0}
            />

            <section id={`history-panel-${tab}`} role="tabpanel" aria-labelledby={`history-tab-${tab}`}>
              {tab === "register" ? (
                <IncidentRegister records={records} days={days} focus={focus} />
              ) : tab === "intel" ? (
                <IntelCenter records={records} access={access} onOpenIncident={openIncident} />
              ) : (
                <DailyReview records={records} days={days} onOpenIncident={openIncident} />
              )}
            </section>
          </>
        )}
      </div>
      </AppShell>
    </main>
  );
}

function SourceStatus({ incidents, events, mode }: { incidents: number; events: number; mode: string }) {
  return (
    <p className={`${surfaceClass("card")} flex items-center gap-2 px-3 py-2 text-xs text-fg-muted`}>
      <StatusDot tone={mode === "supabase" ? "done" : "high"} />
      <span>
        Supabase · <span className="tabular-nums text-fg">{incidents}</span> incidente ·{" "}
        <span className="tabular-nums text-fg">{events}</span> evenimente în jurnal
      </span>
    </p>
  );
}

function DataNotes({
  stale,
  mode,
  orphanEvents,
  duplicateEvents,
  includeDemo,
}: {
  /** datele afișate sunt ultimele primite; conexiunea sau ultima încărcare a eșuat */
  stale: boolean;
  mode: string;
  orphanEvents: number;
  duplicateEvents: number;
  includeDemo: boolean;
}) {
  const notes: string[] = [];
  if (stale) notes.push("Conexiunea la Supabase s-a întrerupt sau ultima încărcare a eșuat: se văd ultimele date primite, care pot fi incomplete.");
  if (mode === "loading") notes.push("Jurnalul incident_events încă se încarcă: cronologiile pot fi incomplete.");
  if (mode === "local") notes.push("Jurnalul incident_events nu e disponibil pe server; se văd doar evenimentele salvate în acest browser.");
  if (orphanEvents > 0) notes.push(`${orphanEvents} evenimente din jurnal nu au un incident corespunzător și nu apar în istoric.`);
  if (duplicateEvents > 0) notes.push(`${duplicateEvents} evenimente primite de mai multe ori au fost afișate o singură dată.`);
  if (notes.length === 0 && !includeDemo) return null;
  return (
    <div className="space-y-1.5 px-1 text-sm text-fg-muted">
      {includeDemo && (
        <p className="flex items-center gap-2">
          <Badge tone="high">Demo</Badge>
          Se văd și incidentele din scenariul demo (supabase/seed.sql). Nu sunt evenimente reale.
        </p>
      )}
      {notes.map((note) => (
        <p key={note}>{note}</p>
      ))}
    </div>
  );
}
