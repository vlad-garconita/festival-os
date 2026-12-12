"use client";

import { useIncidents } from "@/lib/incident-store";
import { SEVERITY_COLOR, SEVERITY_LABEL, STATUS_LABEL, departmentName, zoneName } from "@/lib/labels";
import type { Severity } from "@/lib/types";

const PRIORITY: Record<Severity, number> = { critica: 0, ridicata: 1, medie: 2, scazuta: 3 };

export function IncidentManager() {
  const { incidents } = useIncidents();
  const open = incidents
    .filter((incident) => incident.status !== "rezolvat")
    .sort((a, b) => {
      const first = a.triage ? PRIORITY[a.triage.severity] : -1;
      const second = b.triage ? PRIORITY[b.triage.severity] : -1;
      return first - second;
    });

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-5 py-8">
      <h1 className="font-sign text-4xl font-bold">Incidente după prioritate</h1>
      <p className="mt-2 text-muted">AI-ul recomandă, managerul aprobă din centrul de comandă.</p>
      {open.length === 0 && <p className="mt-8">Niciun incident deschis.</p>}
      <ul className="mt-6 divide-y divide-line">
        {open.map((incident) => (
          <li key={incident.id} className="grid gap-x-8 gap-y-2 py-5 sm:grid-cols-[1fr_12rem]">
            <div>
              <h2 className="text-lg font-semibold">{incident.triage?.type ?? "Incident nou"}</h2>
              <p className="text-sm text-muted">{zoneName(incident.zoneId)}</p>
              <p className="mt-2 leading-relaxed">{incident.triage?.summary ?? incident.description}</p>
            </div>
            <div className="text-sm leading-relaxed">
              {incident.triage && (
                <>
                  <p className="font-semibold" style={{ color: SEVERITY_COLOR[incident.triage.severity] }}>
                    Severitate {SEVERITY_LABEL[incident.triage.severity].toLowerCase()}
                  </p>
                  <p>{departmentName(incident.triage.departmentId)}</p>
                </>
              )}
              <p className={incident.status === "analizat" ? "text-gold" : "text-muted"}>{STATUS_LABEL[incident.status]}</p>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
