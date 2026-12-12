"use client";

import { useState } from "react";
import { SEVERITY_COLOR, SEVERITY_LABEL, STATUS_LABEL, formatTime, zoneName } from "@/lib/labels";
import { escalationOf } from "@/lib/hierarchy";
import { useOpsEvents } from "@/lib/field/events";
import type { Incident } from "@/lib/types";
import {
  countByFilter,
  elapsedSinceReport,
  filterIncidents,
  formatDuration,
  isOpen,
  sortByPriority,
  type IncidentFilter,
} from "./metrics";

interface IncidentListProps {
  incidents: Incident[];
  selectedId: string | null;
  onSelect: (incidentId: string) => void;
  /** incidente sosite recent (Realtime), evidențiate temporar */
  newIds: ReadonlySet<string>;
  now: number | null;
}

const FILTERS: { id: IncidentFilter; label: string }[] = [
  { id: "toate", label: "Toate" },
  { id: "decizie", label: "Așteaptă decizia" },
  { id: "noi", label: "Noi" },
  { id: "in_lucru", label: "În lucru" },
  { id: "rezolvate", label: "Rezolvate" },
];

const EMPTY_MESSAGE: Record<IncidentFilter, string> = {
  toate: "Niciun incident raportat încă.",
  decizie: "Nicio decizie în așteptare.",
  noi: "Niciun raport nou de analizat.",
  in_lucru: "Nicio intervenție în desfășurare.",
  rezolvate: "Niciun incident rezolvat încă.",
};

export function IncidentList({ incidents, selectedId, onSelect, newIds, now }: IncidentListProps) {
  const [filter, setFilter] = useState<IncidentFilter>("toate");
  const { events } = useOpsEvents();
  const counts = countByFilter(incidents);
  const open = incidents.length - counts.rezolvate;
  const visible = sortByPriority(filterIncidents(incidents, filter));

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 px-5 pb-3 pt-4">
        <div>
          <h2 className="font-sign text-2xl font-bold">{open === 1 ? "1 incident deschis" : `${open} incidente deschise`}</h2>
          <p className={`text-sm ${counts.decizie > 0 ? "font-medium text-gold" : "text-muted"}`}>
            {counts.decizie === 0 && "Nicio decizie în așteptare"}
            {counts.decizie === 1 && "1 așteaptă decizia ta"}
            {counts.decizie > 1 && `${counts.decizie} așteaptă decizia ta`}
          </p>
        </div>
        <div role="group" aria-label="Filtrează incidentele" className="flex flex-wrap gap-1.5">
          {FILTERS.map((item) => {
            const active = item.id === filter;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(item.id)}
                className={`flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs font-medium ${
                  active ? "border-ink/40 bg-raised text-ink" : "border-line text-muted hover:text-ink"
                }`}
              >
                {item.label}
                <span
                  className={`tabular-nums ${
                    item.id === "decizie" && counts.decizie > 0 ? "text-gold" : active ? "text-ink" : "text-muted"
                  }`}
                >
                  {counts[item.id]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {visible.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted">{EMPTY_MESSAGE[filter]}</p>
      ) : (
        <ul aria-label="Incidente" className="border-t border-line lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
          {visible.map((incident) => (
            <IncidentRow
              key={incident.id}
              incident={incident}
              selected={incident.id === selectedId}
              isNew={newIds.has(incident.id)}
              escalated={now !== null && escalationOf(incident, incidents, events, now) !== null}
              now={now}
              onSelect={onSelect}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

interface IncidentRowProps {
  incident: Incident;
  selected: boolean;
  isNew: boolean;
  escalated: boolean;
  now: number | null;
  onSelect: (incidentId: string) => void;
}

function IncidentRow({ incident, selected, isNew, escalated, now, onSelect }: IncidentRowProps) {
  const done = incident.status === "rezolvat";
  const awaiting = incident.status === "analizat";
  const severity = incident.triage?.severity ?? null;
  const critical = severity === "critica" && !done;
  const barColor = done ? "var(--color-done)" : severity ? SEVERITY_COLOR[severity] : "var(--color-low)";
  const reported = incident.history[0]?.at;
  const elapsed = now !== null && isOpen(incident) ? elapsedSinceReport(incident, now) : null;
  const title = incident.triage?.type ?? "Incident nou";

  const background = selected ? "bg-raised" : isNew ? "bg-medium/10" : critical ? "bg-critical/5" : "hover:bg-surface";

  return (
    <li className="border-b border-line/60">
      <button
        type="button"
        aria-pressed={selected}
        aria-label={`${title}, ${zoneName(incident.zoneId)}, ${STATUS_LABEL[incident.status]}${isNew ? ", nou" : ""}`}
        onClick={() => onSelect(incident.id)}
        className={`relative flex w-full gap-3 py-3 pl-5 pr-4 text-left ${background}`}
      >
        <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: barColor }} />
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-3">
            <span className={`min-w-0 font-semibold ${done ? "text-muted" : ""}`}>{title}</span>
            <span className="shrink-0 text-xs tabular-nums text-muted">
              {reported ? formatTime(reported) : "–"}
              {elapsed !== null && <span className="block text-right">{formatDuration(elapsed)}</span>}
            </span>
          </span>
          <span className="block truncate text-sm text-muted">{zoneName(incident.zoneId)}</span>
          <span className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
            {isNew && (
              <span className="rounded bg-medium/20 px-1.5 py-0.5 font-semibold uppercase tracking-wide text-medium">Nou</span>
            )}
            {critical && (
              <span className="rounded bg-critical/15 px-1.5 py-0.5 font-semibold uppercase tracking-wide text-critical">
                {SEVERITY_LABEL.critica}
              </span>
            )}
            <span className={awaiting ? "font-semibold text-gold" : done ? "text-done" : "text-muted"}>
              {STATUS_LABEL[incident.status]}
            </span>
            {escalated && <span className="rounded border border-gold/50 px-1.5 py-0.5 font-semibold text-gold">Urcat la director</span>}
          </span>
        </span>
      </button>
    </li>
  );
}
