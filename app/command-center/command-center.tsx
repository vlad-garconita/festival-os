"use client";

import { useState } from "react";
import { useBackupTriage } from "@/lib/ai/backup-triage";
import { useAutoDispatch } from "@/lib/dispatch/use-auto-dispatch";
import { useOpsEvents } from "@/lib/field/events";
import { useIncidents } from "@/lib/incident-store";
import { TEAMS } from "@/lib/mock-data";
import type { Incident } from "@/lib/types";
import { FestivalMap } from "@/components/map-3d/festival-map";
import { StatusDot } from "@/components/ui/status-dot";
import { surfaceClass } from "@/components/ui/surface";
import { IncidentDetails } from "./incident-details";
import { IncidentList } from "./incident-list";
import { KpiStrip } from "./kpi-strip";
import { summarize } from "./metrics";
import { TeamOverview } from "./team-overview";
import { useNewArrivals } from "./use-new-arrivals";
import { useNow } from "./use-now";

/**
 * Pe ecrane mari pagina ocupă exact înălțimea rămasă sub antet (oricât de înalt e antetul),
 * iar coloanele derulează independent. Pe tabletă și telefon conținutul curge normal.
 */
const MAIN_CLASS =
  "ds-scope relative isolate flex flex-1 flex-col gap-3 p-3 sm:p-4 lg:min-h-0 lg:flex-[1_1_0px] lg:overflow-hidden";

/** Panourile de sticlă ale paginii (Glass View, densitatea console). */
const PANEL = `${surfaceClass("panel")} overflow-hidden`;

/**
 * Harta (modulul map-3d) desenează zonele cu tokenurile surface/raised/line/ink. Aici, doar pentru ea,
 * le dăm nuanțe translucide de blue (structură), ca să se vadă sticla de sub ele, fără să modificăm componenta.
 * Incidentele de pe hartă păstrează culorile de severitate.
 */
const MAP_TONES =
  "[--map-panel:#0c1730] [--color-surface:rgb(59_130_255/0.12)] [--color-raised:rgb(59_130_255/0.22)] [--color-line:rgb(140_190_255/0.36)] [--color-ink:var(--color-fg)]";

export function CommandCenter() {
  const { incidents, loading, live, online } = useIncidents();
  useBackupTriage();
  // Dispecerat automat (ridicat / critic) dacă niciun telefon nu l-a pornit în 5 s.
  useAutoDispatch({ graceMs: 5000 });

  if (loading) {
    return (
      <main className={MAIN_CLASS} data-density="console">
        <div aria-hidden className="ds-backdrop" />
        <h1 className="sr-only">Centru de comandă</h1>
        <KpiStrip summary={null} live={live} online={online} />
        <p role="status" className={`${PANEL} p-5 text-fg-muted`}>
          Se încarcă incidentele.
        </p>
      </main>
    );
  }

  return <Dashboard incidents={incidents} live={live} online={online} />;
}

interface DashboardProps {
  incidents: Incident[];
  live: boolean;
  online: boolean;
}

function Dashboard({ incidents, live, online }: DashboardProps) {
  const now = useNow();
  const { events } = useOpsEvents();
  const newIds = useNewArrivals(incidents, now);
  const [selectedId, setSelectedId] = useState<string | null>(
    () => (incidents.find((incident) => incident.status === "analizat") ?? incidents[0])?.id ?? null,
  );
  const selected = incidents.find((incident) => incident.id === selectedId) ?? null;
  // Fără ora curentă (la hidratare), `oldestAwaitingDecision` iese `null`; restul nu depinde de ea.
  const summary = summarize(incidents, TEAMS, now ?? 0);

  return (
    <main className={MAIN_CLASS} data-density="console">
      <div aria-hidden className="ds-backdrop" />
      <h1 className="sr-only">Centru de comandă</h1>
      <KpiStrip summary={summary} live={live} online={online} />

      <div className="grid flex-1 gap-3 md:grid-cols-2 lg:min-h-0 lg:grid-cols-[20rem_minmax(0,1fr)_24rem] lg:grid-rows-[minmax(0,1fr)]">
        <section aria-label="Lista incidentelor" className={`${PANEL} order-2 lg:order-none lg:min-h-0`}>
          <IncidentList
            incidents={incidents}
            selectedId={selectedId}
            onSelect={setSelectedId}
            newIds={newIds}
            now={now}
          />
        </section>

        <div className="order-1 flex flex-col gap-3 md:col-span-2 lg:order-none lg:col-span-1 lg:min-h-0">
          <section aria-label="Hartă" className={`${PANEL} flex min-h-80 flex-1 flex-col lg:min-h-0`}>
            <div className="flex items-center justify-between gap-3 px-4 pt-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-fg-muted">
              <span className="flex items-center gap-2">
                <StatusDot tone="secondary" />
                Harta operațională
              </span>
              <span className="normal-case tracking-normal text-fg-subtle">incidente deschise, după severitate</span>
            </div>
            <div className={`min-h-0 flex-1 p-3 ${MAP_TONES}`}>
              <FestivalMap incidents={incidents} events={events} selectedId={selectedId} onSelect={setSelectedId} />
            </div>
          </section>
          <div className={`${PANEL} lg:max-h-[42%] lg:shrink-0 lg:overflow-y-auto`}>
            <TeamOverview teams={TEAMS} incidents={incidents} selectedId={selectedId} onSelectIncident={setSelectedId} />
          </div>
        </div>

        <section aria-label="Detalii incident" className={`${PANEL} order-3 lg:order-none lg:min-h-0 lg:overflow-y-auto`}>
          {selected ? (
            <IncidentDetails key={selected.id} incident={selected} />
          ) : (
            <p className="p-5 text-fg-muted">Alege un incident din listă, de pe hartă sau din lista echipelor.</p>
          )}
        </section>
      </div>
    </main>
  );
}
