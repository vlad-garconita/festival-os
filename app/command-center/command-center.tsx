"use client";

import { useState } from "react";
import { useBackupTriage } from "@/lib/ai/backup-triage";
import { useIncidents } from "@/lib/incident-store";
import { TEAMS } from "@/lib/mock-data";
import type { Incident } from "@/lib/types";
import { FestivalMap } from "@/components/map-3d/festival-map";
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
const MAIN_CLASS = "flex flex-1 flex-col lg:min-h-0 lg:flex-[1_1_0px] lg:overflow-hidden";

export function CommandCenter() {
  const { incidents, loading, live, online } = useIncidents();
  useBackupTriage();

  if (loading) {
    return (
      <main className={MAIN_CLASS}>
        <h1 className="sr-only">Centru de comandă</h1>
        <KpiStrip summary={null} live={live} online={online} />
        <p role="status" className="p-5 text-muted">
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
  const newIds = useNewArrivals(incidents, now);
  const [selectedId, setSelectedId] = useState<string | null>(
    () => (incidents.find((incident) => incident.status === "analizat") ?? incidents[0])?.id ?? null,
  );
  const selected = incidents.find((incident) => incident.id === selectedId) ?? null;
  // Fără ora curentă (la hidratare), `oldestAwaitingDecision` iese `null`; restul nu depinde de ea.
  const summary = summarize(incidents, TEAMS, now ?? 0);

  return (
    <main className={MAIN_CLASS}>
      <h1 className="sr-only">Centru de comandă</h1>
      <KpiStrip summary={summary} live={live} online={online} />

      <div className="grid flex-1 md:grid-cols-2 lg:min-h-0 lg:grid-cols-[20rem_minmax(0,1fr)_24rem] lg:grid-rows-[minmax(0,1fr)]">
        <section
          aria-label="Lista incidentelor"
          className="order-2 border-t border-line md:border-r lg:order-none lg:min-h-0 lg:border-t-0"
        >
          <IncidentList
            incidents={incidents}
            selectedId={selectedId}
            onSelect={setSelectedId}
            newIds={newIds}
            now={now}
          />
        </section>

        <div className="order-1 flex flex-col md:col-span-2 lg:order-none lg:col-span-1 lg:min-h-0">
          <section aria-label="Hartă" className="min-h-80 flex-1 p-4 lg:min-h-0">
            <FestivalMap incidents={incidents} selectedId={selectedId} onSelect={setSelectedId} />
          </section>
          <div className="border-t border-line lg:max-h-[42%] lg:shrink-0 lg:overflow-y-auto">
            <TeamOverview teams={TEAMS} incidents={incidents} selectedId={selectedId} onSelectIncident={setSelectedId} />
          </div>
        </div>

        <section
          aria-label="Detalii incident"
          className="order-3 border-t border-line bg-surface lg:order-none lg:min-h-0 lg:overflow-y-auto lg:border-l lg:border-t-0"
        >
          {selected ? (
            <IncidentDetails key={selected.id} incident={selected} />
          ) : (
            <p className="p-5 text-muted">Alege un incident din listă, de pe hartă sau din lista echipelor.</p>
          )}
        </section>
      </div>
    </main>
  );
}
