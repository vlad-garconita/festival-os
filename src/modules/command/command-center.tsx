"use client";

import { useState } from "react";
import { useIncidents } from "@/modules/data/incident-store";
import { FestivalMap } from "@/modules/map/festival-map";
import { IncidentDetails } from "./incident-details";
import { IncidentList } from "./incident-list";

export function CommandCenter() {
  const { incidents } = useIncidents();
  const [selectedId, setSelectedId] = useState<string | null>(incidents[0]?.id ?? null);
  const selected = incidents.find((incident) => incident.id === selectedId) ?? null;

  return (
    <main className="grid flex-1 lg:h-[calc(100dvh-65px)] lg:flex-none lg:grid-cols-[19rem_minmax(0,1fr)_22rem]">
      <h1 className="sr-only">Centru de comandă</h1>
      <section aria-label="Incidente" className="order-2 overflow-y-auto border-line lg:order-none lg:border-r">
        <IncidentList incidents={incidents} selectedId={selectedId} onSelect={setSelectedId} />
      </section>
      <section aria-label="Hartă" className="order-1 min-h-72 p-4 lg:order-none lg:min-h-0">
        <FestivalMap incidents={incidents} selectedId={selectedId} onSelect={setSelectedId} />
      </section>
      <section aria-label="Detalii incident" className="order-3 overflow-y-auto border-line bg-surface lg:order-none lg:border-l">
        {selected ? (
          <IncidentDetails key={selected.id} incident={selected} />
        ) : (
          <p className="p-5 text-muted">Alege un incident din listă sau de pe hartă.</p>
        )}
      </section>
    </main>
  );
}
