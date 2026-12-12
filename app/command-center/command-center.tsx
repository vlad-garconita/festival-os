"use client";

import { useState } from "react";
import { useIncidents } from "@/lib/incident-store";
import { FestivalMap } from "@/components/map-3d/festival-map";
import { IncidentDetails } from "./incident-details";
import { IncidentList } from "./incident-list";

export function CommandCenter() {
  const { incidents, loading } = useIncidents();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = incidents.find((incident) => incident.id === selectedId) ?? incidents[0] ?? null;

  if (loading) return <main className="p-5 text-muted">Se încarcă incidentele.</main>;

  return (
    <main className="grid flex-1 lg:h-[calc(100dvh-65px)] lg:flex-none lg:grid-cols-[19rem_minmax(0,1fr)_22rem]">
      <h1 className="sr-only">Centru de comandă</h1>
      <section aria-label="Incidente" className="order-2 overflow-y-auto border-line lg:order-none lg:border-r">
        <IncidentList incidents={incidents} selectedId={selected?.id ?? null} onSelect={setSelectedId} />
      </section>
      <section aria-label="Hartă" className="order-1 min-h-72 p-4 lg:order-none lg:min-h-0">
        <FestivalMap incidents={incidents} selectedId={selected?.id ?? null} onSelect={setSelectedId} />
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
