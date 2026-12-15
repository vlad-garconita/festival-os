"use client";

import { useMemo, useState } from "react";
import { FestivalMap } from "@/components/map-3d/festival-map";
import { useOpsEvents } from "@/lib/field/events";
import { useFieldSession } from "@/lib/field/session";
import { useIncidents } from "@/lib/incident-store";
import { FESTIVAL, ZONES } from "@/lib/mock-data";
import { SEVERITY_COLOR, SEVERITY_LABEL, STATUS_LABEL, zoneName } from "@/lib/labels";
import { useGps } from "@/lib/field/use-gps";
import { GlassCard } from "../_components/ui/glass-card";
import { MagneticButton, MagneticLink } from "../_components/ui/magnetic-button";
import { AnimatedBadge, StatusIndicator } from "../_components/ui/status-indicator";

export default function FieldMapPage() {
  const { incidents } = useIncidents();
  const { events } = useOpsEvents();
  const { team } = useFieldSession();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const gps = useGps();
  const { position, fix } = gps;
  const x = position?.x;
  const y = position?.y;
  const accuracy = fix?.accuracy;
  const userLocation = useMemo(
    () => (gps.active && x !== undefined && y !== undefined && accuracy !== undefined ? { point: [x, y] as const, accuracy } : null),
    [gps.active, x, y, accuracy],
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

      <div className="glass-panel relative aspect-[4/5] overflow-hidden sm:aspect-[4/3]">
        <FestivalMap
          incidents={incidents}
          selectedId={selectedId}
          onSelect={setSelectedId}
          focusZoneId={team?.zoneId ?? null}
          events={events}
          ownTeamId={team?.id ?? null}
          variant="mobile"
          userLocation={userLocation}
        />
      </div>

      {gps.linked ? (
        <MagneticButton variant="secondary" block onClick={gps.active ? gps.stop : gps.start}>
          {gps.active ? "Oprește locația" : "Unde sunt eu"}
        </MagneticButton>
      ) : (
        <MagneticLink href="/field/report" variant="secondary" block>
          Leagă GPS-ul din raport
        </MagneticLink>
      )}
      {(gps.error || gps.active) && (
        <p role="status" className="text-sm leading-relaxed">
          {gps.error ?? (userLocation && accuracy !== undefined ? `Ești în cercul albastru, cu o marjă de ±${Math.ceil(accuracy)} m.` : gps.outside ? "Ești în afara hărții." : "Caut poziția…")}
        </p>
      )}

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
