"use client";

import { useState } from "react";
import { FestivalMap } from "@/components/map-3d/festival-map";
import { useFieldSession } from "@/lib/field/session";
import { useIncidents } from "@/lib/incident-store";
import { SEVERITY_COLOR, SEVERITY_LABEL, STATUS_LABEL, zoneName } from "@/lib/labels";

// Folosește aceeași hartă ca restul aplicației, prin FestivalMapProps.
// Când harta 3D (branch map-3d) e gata și păstrează aceleași props, apare aici fără alte schimbări.
export default function FieldMapPage() {
  const { incidents } = useIncidents();
  const { team } = useFieldSession();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = incidents.find((incident) => incident.id === selectedId) ?? null;

  return (
    <main>
      <h1 className="font-sign text-4xl font-bold">Harta festivalului</h1>
      <p className="mt-1 text-sm text-muted">
        Postul tău: {team ? zoneName(team.zoneId) : "—"}. Atinge un incident ca să vezi detaliile.
      </p>

      <div className="mt-4 aspect-[100/66] overflow-hidden rounded-lg border border-line bg-night">
        <FestivalMap incidents={incidents} selectedId={selectedId} onSelect={setSelectedId} />
      </div>

      {selected ? (
        <article className="mt-4 rounded-lg border border-line bg-surface/80 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold">{selected.triage?.type ?? "Incident în analiză"}</h2>
              <p className="text-sm text-muted">{zoneName(selected.zoneId)}</p>
            </div>
            {selected.triage && (
              <span className="text-sm font-bold" style={{ color: SEVERITY_COLOR[selected.triage.severity] }}>
                {SEVERITY_LABEL[selected.triage.severity]}
              </span>
            )}
          </div>
          <p className="mt-2 text-sm leading-relaxed">{selected.triage?.summary ?? selected.description}</p>
          <p className="mt-2 text-sm text-muted">{STATUS_LABEL[selected.status]}</p>
        </article>
      ) : (
        <p className="mt-4 text-sm text-muted">Harta interactivă 3D e în lucru; până atunci, aceasta e versiunea 2D.</p>
      )}
    </main>
  );
}
