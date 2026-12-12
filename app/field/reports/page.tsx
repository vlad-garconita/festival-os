"use client";

import { useFieldSync } from "@/lib/field/sync";
import { useIncidents } from "@/lib/incident-store";
import { HISTORY_LABEL, SEVERITY_COLOR, STATUS_LABEL, formatTime, teamName, zoneName } from "@/lib/labels";
import { GlassCard } from "../_components/ui/glass-card";
import { MagneticButton } from "../_components/ui/magnetic-button";
import { StatusIndicator } from "../_components/ui/status-indicator";

export default function FieldReportsPage() {
  const { incidents } = useIncidents();
  const { pending, myReportIds, online, retry } = useFieldSync();
  const sent = incidents.filter((incident) => myReportIds.includes(incident.id));

  return (
    <main>
      <p className="eyebrow">Istoric</p>
      <h1 className="mt-1 font-sign text-5xl font-extrabold leading-none text-holo">Rapoartele mele</h1>

      {pending.length > 0 && (
        <section className="mt-6">
          <StatusIndicator live color="var(--color-high)" label={`Pe telefon, netrimise · ${pending.length}`} className="text-sm font-bold text-high" />
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {online ? "Se trimit acum." : "Pleacă automat când revine conexiunea. Centrul de comandă nu le vede încă."}
          </p>
          <div className="stagger mt-3 space-y-3">
            {pending.map((item) => (
              <GlassCard key={item.id} depth="card" glow="var(--color-high)" className="p-4">
                <p className="text-xs text-muted">
                  {zoneName(item.zoneId)} · salvat la {formatTime(item.reportedAt)} · {item.id}
                  {item.photoUrl && " · cu poză"}
                </p>
                <p className="mt-1 text-sm leading-relaxed">{item.description}</p>
              </GlassCard>
            ))}
          </div>
          {online && (
            <MagneticButton variant="secondary" block className="mt-3" onClick={retry}>
              Reîncearcă trimiterea
            </MagneticButton>
          )}
        </section>
      )}

      <section className="mt-6">
        {sent.length === 0 && pending.length === 0 && (
          <GlassCard depth="card" className="p-5 text-sm text-muted">
            Nu ai trimis niciun raport în sesiunea asta.
          </GlassCard>
        )}
        <div className="stagger space-y-3">
          {sent.map((incident) => {
            const accent = incident.triage ? SEVERITY_COLOR[incident.triage.severity] : "var(--cyan)";
            return (
              <GlassCard key={incident.id} depth="card" lift glow={accent} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-bold">{incident.triage?.type ?? "În analiză"}</h2>
                    <p className="text-xs text-muted">
                      {zoneName(incident.zoneId)} · {incident.id}
                    </p>
                  </div>
                  <StatusIndicator
                    live={incident.status !== "rezolvat"}
                    color={incident.status === "rezolvat" ? "var(--color-done)" : "var(--cyan)"}
                    label={STATUS_LABEL[incident.status]}
                    className="shrink-0 text-xs font-bold"
                  />
                </div>
                {incident.photoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- poza raportului e un data URL local
                  <img src={incident.photoUrl} alt="Poza raportului" className="mt-3 max-h-40 w-full rounded-xl object-cover" />
                )}
                <p className="mt-3 text-sm leading-relaxed">{incident.description}</p>
                {incident.teamId && <p className="mt-2 text-xs text-muted">Echipă: {teamName(incident.teamId)}</p>}
                <ol className="mt-3 space-y-1.5 border-l border-[rgb(57_230_255/0.25)] pl-3 text-xs text-muted">
                  {incident.history.map((entry) => (
                    <li key={`${entry.at}-${entry.status}`}>
                      <span className="text-ink">{formatTime(entry.at)}</span> · {HISTORY_LABEL[entry.status]} · {entry.actor}
                    </li>
                  ))}
                </ol>
              </GlassCard>
            );
          })}
        </div>
      </section>
    </main>
  );
}
