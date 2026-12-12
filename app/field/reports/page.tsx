"use client";

import { useFieldSync } from "@/lib/field/sync";
import { useIncidents } from "@/lib/incident-store";
import { HISTORY_LABEL, STATUS_LABEL, formatTime, teamName, zoneName } from "@/lib/labels";

export default function FieldReportsPage() {
  const { incidents } = useIncidents();
  const { pending, myReportIds, online, retry } = useFieldSync();
  const sent = incidents.filter((incident) => myReportIds.includes(incident.id));

  return (
    <main>
      <h1 className="font-sign text-4xl font-bold">Rapoartele mele</h1>

      {pending.length > 0 && (
        <section className="mt-6">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-high">Pe telefon, netrimise ({pending.length})</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted">
            {online ? "Se trimit acum." : "Pleacă automat când revine conexiunea. Centrul de comandă nu le vede încă."}
          </p>
          <ul className="mt-3 space-y-3">
            {pending.map((item) => (
              <li key={item.id} className="rounded-lg border border-high/40 bg-surface/80 p-4">
                <p className="text-sm text-muted">
                  {zoneName(item.zoneId)} · salvat la {formatTime(item.reportedAt)} · {item.id}
                </p>
                <p className="mt-1 leading-relaxed">{item.description}</p>
                {item.lastError && <p className="mt-2 text-sm text-critical">Eroare: {item.lastError}</p>}
              </li>
            ))}
          </ul>
          {online && (
            <button type="button" onClick={retry} className="mt-3 text-sm font-semibold text-ink">
              Reîncearcă trimiterea
            </button>
          )}
        </section>
      )}

      <section className="mt-6">
        {sent.length === 0 && pending.length === 0 && <p className="text-muted">Nu ai trimis niciun raport încă.</p>}
        <ul className="space-y-3">
          {sent.map((incident) => (
            <li key={incident.id} className="rounded-lg border border-line bg-surface/80 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-semibold">{incident.triage?.type ?? "În analiză"}</h2>
                  <p className="text-sm text-muted">
                    {zoneName(incident.zoneId)} · {incident.id}
                  </p>
                </div>
                <span className={`shrink-0 text-sm font-semibold ${incident.status === "rezolvat" ? "text-done" : "text-ink"}`}>
                  {STATUS_LABEL[incident.status]}
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed">{incident.description}</p>
              {incident.teamId && <p className="mt-2 text-sm text-muted">Echipă: {teamName(incident.teamId)}</p>}
              <ol className="mt-3 space-y-1 border-l border-line pl-3 text-xs text-muted">
                {incident.history.map((entry) => (
                  <li key={`${entry.at}-${entry.status}`}>
                    {formatTime(entry.at)} · {HISTORY_LABEL[entry.status]} · {entry.actor}
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
