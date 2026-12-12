"use client";

import { useIncidents } from "@/lib/incident-store";
import { HISTORY_LABEL, formatTime, zoneName } from "@/lib/labels";

export function AuditLog() {
  const { incidents } = useIncidents();
  const entries = incidents
    .flatMap((incident) => incident.history.map((entry) => ({ ...entry, incident })))
    .reverse()
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-8">
      <h1 className="font-sign text-4xl font-bold">Istoric operațional</h1>
      <p className="mt-2 text-muted">Fiecare decizie și intervenție, cu ora și responsabilul.</p>
      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-xl text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="py-2 pr-4 font-medium">Ora</th>
              <th className="py-2 pr-4 font-medium">Incident</th>
              <th className="py-2 pr-4 font-medium">Zona</th>
              <th className="py-2 pr-4 font-medium">Ce s-a întâmplat</th>
              <th className="py-2 font-medium">Cine</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {entries.map((entry) => (
              <tr key={`${entry.incident.id}-${entry.status}`}>
                <td className="py-3 pr-4 tabular-nums text-muted">{formatTime(entry.at)}</td>
                <td className="py-3 pr-4 font-semibold">{entry.incident.triage?.type ?? entry.incident.id}</td>
                <td className="py-3 pr-4">{zoneName(entry.incident.zoneId)}</td>
                <td className="py-3 pr-4">{HISTORY_LABEL[entry.status]}</td>
                <td className="py-3">{entry.actor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
