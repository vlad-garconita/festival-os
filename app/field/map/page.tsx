"use client";

import { useMemo, useState } from "react";
import { useFieldSession } from "@/lib/field/session";
import { useIncidents } from "@/lib/incident-store";
import { FESTIVAL, ZONES } from "@/lib/mock-data";
import { SEVERITY_COLOR, SEVERITY_LABEL, STATUS_LABEL, zoneName } from "@/lib/labels";
import { FestivalMapSlot, type MapIncidentRef } from "../_components/festival-map-slot";
import { GlassCard } from "../_components/ui/glass-card";
import { AnimatedBadge, StatusIndicator } from "../_components/ui/status-indicator";

export default function FieldMapPage() {
  const { incidents } = useIncidents();
  const { team } = useFieldSession();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const mapIncidents = useMemo<MapIncidentRef[]>(
    () =>
      incidents.map((incident) => ({
        id: incident.id,
        zoneId: incident.zoneId,
        status: incident.status,
        severity: incident.triage?.severity ?? null,
        label: incident.triage?.type ?? "În analiză",
        reportedAt: incident.history[0]?.at ?? "",
      })),
    [incidents],
  );
  const open = incidents.filter((incident) => incident.status !== "rezolvat");
  const byZone = ZONES.map((zone) => ({ zone, items: open.filter((incident) => incident.zoneId === zone.id) })).filter((group) => group.items.length > 0);

  return (
    <main className="space-y-4">
      <div>
        <p className="eyebrow">{FESTIVAL.name} · {open.length} incidente deschise</p>
        <h1 className="mt-1 font-sign text-5xl font-extrabold leading-none text-holo">Hartă</h1>
        <p className="mt-2 text-sm text-muted">
          {team ? "Postul tău: " : "Fără post fix"}<span className="text-ink">{team ? zoneName(team.zoneId) : ""}</span>
        </p>
      </div>

      <FestivalMapSlot
        festivalId="nova-fest-2027"
        zones={ZONES.map(({ id, name, kind }) => ({ id, name, kind }))}
        incidents={mapIncidents}
        selectedIncidentId={selectedId}
        focusZoneId={team?.zoneId ?? null}
        onSelectIncident={setSelectedId}
      />

      <section aria-label="Incidente deschise pe zone" className="space-y-3">
        <h2 className="font-sign text-2xl font-bold">Pe zone</h2>
        {byZone.length === 0 && <GlassCard className="p-4 text-sm text-muted">Niciun incident deschis.</GlassCard>}
        {byZone.map(({ zone, items }) => (
          <GlassCard key={zone.id} depth="card" className="p-4" glow={zone.id === team?.zoneId ? "var(--cyan)" : undefined}>
            <p className="flex items-center justify-between text-sm font-bold">
              {zone.name}
              {zone.id === team?.zoneId && <span className="text-xs font-semibold text-[var(--cyan)]">postul tău</span>}
            </p>
            <ul className="mt-2 space-y-2">
              {items.map((incident) => (
                <li key={incident.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(incident.id === selectedId ? null : incident.id)}
                    aria-expanded={incident.id === selectedId}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-2 py-2 text-left text-sm hover:bg-white/5"
                  >
                    <StatusIndicator
                      live={incident.triage?.severity === "critica"}
                      color={incident.triage ? SEVERITY_COLOR[incident.triage.severity] : "var(--color-low)"}
                      label={incident.triage?.type ?? "În analiză"}
                    />
                    <span className="text-xs text-muted">{STATUS_LABEL[incident.status]}</span>
                  </button>
                  {incident.id === selectedId && (
                    <div className="pop-in mt-1 rounded-xl bg-black/25 p-3 text-sm leading-relaxed">
                      {incident.triage && (
                        <AnimatedBadge color={SEVERITY_COLOR[incident.triage.severity]}>{SEVERITY_LABEL[incident.triage.severity]}</AnimatedBadge>
                      )}
                      <p className="mt-2">{incident.triage?.summary ?? incident.description}</p>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </GlassCard>
        ))}
      </section>
    </main>
  );
}
