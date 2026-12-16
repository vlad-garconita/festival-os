"use client";

import { useRef, useState } from "react";
import { useBackupTriage } from "@/lib/ai/backup-triage";
import { useAutoDispatch } from "@/lib/dispatch/use-auto-dispatch";
import { useOpsEvents } from "@/lib/field/events";
import { dataAge } from "@/lib/local-copy";
import { useIncidents } from "@/lib/incident-store";
import { TEAMS } from "@/lib/mock-data";
import type { Incident } from "@/lib/types";
import { createLocalValue } from "@/lib/field/local-value";
import { FestivalMap } from "@/components/map-3d/festival-map";
import { NO_FILTER } from "@/components/map-3d/groups";
import { Button } from "@/components/ui/button";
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

/** Ce panouri țin deschise lângă hartă, pe dispozitivul ăsta. Detaliile apar singure când alegi un incident. */
interface Panels {
  list: boolean;
  teams: boolean;
}

const DEFAULT_PANELS: Panels = { list: true, teams: false };

const savedPanels = createLocalValue<Panels>("festival-os.command-center.panels", (raw) => {
  try {
    const value = JSON.parse(raw ?? "null") as Partial<Panels> | null;
    return { list: value?.list !== false, teams: value?.teams === true };
  } catch {
    return DEFAULT_PANELS;
  }
});

/** Harta ia tot locul rămas. */
function columns(list: boolean, details: boolean) {
  if (list && details) return "lg:grid-cols-[20rem_minmax(0,1fr)_24rem]";
  if (list) return "lg:grid-cols-[20rem_minmax(0,1fr)]";
  return details ? "lg:grid-cols-[minmax(0,1fr)_24rem]" : "lg:grid-cols-[minmax(0,1fr)]";
}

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

export function Dashboard({ incidents, live, online }: DashboardProps) {
  const now = useNow();
  const { events } = useOpsEvents();
  const { syncedAt } = useIncidents();
  const newIds = useNewArrivals(incidents, now);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [filter, setFilter] = useState(NO_FILTER);
  const panels = savedPanels.useValue() ?? DEFAULT_PANELS;
  const pageRef = useRef<HTMLElement>(null);
  const selected = incidents.find((incident) => incident.id === selectedId) ?? null;
  // Fără ora curentă (la hidratare), `oldestAwaitingDecision` iese `null`; restul nu depinde de ea.
  const summary = summarize(incidents, TEAMS, now ?? 0, events);

  return (
    <main ref={pageRef} className={`${MAIN_CLASS} bg-night`} data-density="console">
      <div aria-hidden className="ds-backdrop" />
      <h1 className="sr-only">Centru de comandă</h1>
      {/* pe tot ecranul, locul e al hărții; aceleași numere sunt în filtrele ei */}
      <div className="in-[:fullscreen]:hidden">
        <KpiStrip summary={summary} live={live} online={online} age={now === null ? null : dataAge(syncedAt, now)} />
      </div>

      <div className={`grid flex-1 gap-3 md:grid-cols-2 lg:min-h-0 lg:grid-rows-[minmax(0,1fr)] ${columns(panels.list, selected !== null)}`}>
        {panels.list && (
          <section aria-label="Lista incidentelor" className={`${PANEL} order-3 max-lg:h-[32rem] md:order-2 lg:order-none lg:min-h-0`}>
            <IncidentList
              incidents={incidents}
              selectedId={selectedId}
              onSelect={setSelectedId}
              newIds={newIds}
              now={now}
              mapFilter={filter}
              onMapFilterChange={setFilter}
            />
          </section>
        )}

        <div className="order-1 flex flex-col gap-3 md:col-span-2 lg:order-none lg:col-span-1 lg:min-h-0">
          <section aria-label="Hartă" className={`${PANEL} flex min-h-[70dvh] flex-1 flex-col lg:min-h-0`}>
            <div className={`min-h-0 flex-1 p-2 ${MAP_TONES}`}>
              <FestivalMap
                incidents={incidents}
                events={events}
                selectedId={selectedId}
                onSelect={setSelectedId}
                filter={filter}
                onFilterChange={setFilter}
                fullscreenRef={pageRef}
                newIds={newIds}
              />
            </div>
          </section>
          <div className={`${PANEL} flex items-start lg:max-h-[42%] lg:shrink-0 lg:overflow-y-auto`}>
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={panels.list}
              onClick={() => savedPanels.write({ ...panels, list: !panels.list })}
              className="my-2 ml-2 shrink-0"
            >
              {panels.list ? "Ascunde lista" : "Arată lista"}
            </Button>
            <TeamOverview teams={TEAMS} incidents={incidents} events={events} selectedId={selectedId} onSelectIncident={setSelectedId}
              open={panels.teams}
              onToggle={() => savedPanels.write({ ...panels, teams: !panels.teams })}
            />
          </div>
        </div>

        {selected && (
          <section aria-label="Detalii incident" className={`${PANEL} order-2 md:order-3 lg:order-none lg:min-h-0 lg:overflow-y-auto`}>
            <div className="flex justify-end px-3 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setSelectedId(null)}>
                Închide detaliile
              </Button>
            </div>
            <IncidentDetails key={selected.id} incident={selected} />
          </section>
        )}
      </div>
    </main>
  );
}
