import { SEVERITY_COLOR, STATUS_LABEL, formatTime, zoneName } from "@/lib/labels";
import type { Incident } from "@/lib/types";

interface IncidentListProps {
  incidents: Incident[];
  selectedId: string | null;
  onSelect: (incidentId: string) => void;
}

export function IncidentList({ incidents, selectedId, onSelect }: IncidentListProps) {
  const waiting = incidents.filter((incident) => incident.status === "analizat").length;
  const open = incidents.filter((incident) => incident.status !== "rezolvat").length;

  return (
    <>
      <div className="px-5 pb-4 pt-5">
        <h2 className="font-sign text-3xl font-bold">{open === 1 ? "1 incident deschis" : `${open} incidente deschise`}</h2>
        <p className={`mt-1 text-sm ${waiting > 0 ? "text-gold" : "text-muted"}`}>
          {waiting === 0 && "Nicio decizie în așteptare"}
          {waiting === 1 && "1 așteaptă decizia ta"}
          {waiting > 1 && `${waiting} așteaptă decizia ta`}
        </p>
      </div>
      <ul>
        {incidents.map((incident) => {
          const selected = incident.id === selectedId;
          const done = incident.status === "rezolvat";
          const color = done
            ? "var(--color-done)"
            : incident.triage
              ? SEVERITY_COLOR[incident.triage.severity]
              : "var(--color-low)";
          return (
            <li key={incident.id}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect(incident.id)}
                className={`flex w-full gap-3 px-5 py-3 text-left ${selected ? "bg-raised" : "hover:bg-surface"}`}
              >
                <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ background: color }} />
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-3">
                    <span className={`font-semibold ${done ? "text-muted" : ""}`}>
                      {incident.triage?.type ?? "Incident nou"}
                    </span>
                    <span className="text-sm tabular-nums text-muted">{formatTime(incident.history[0].at)}</span>
                  </span>
                  <span className="block text-sm text-muted">{zoneName(incident.zoneId)}</span>
                  <span className={`block text-sm ${incident.status === "analizat" ? "text-gold" : "text-muted"}`}>
                    {STATUS_LABEL[incident.status]}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
