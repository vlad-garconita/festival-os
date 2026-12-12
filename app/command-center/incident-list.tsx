"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { SEVERITY_COLOR, SEVERITY_LABEL, STATUS_LABEL, formatTime, zoneName } from "@/lib/labels";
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
  const counts = countByFilter(incidents);
  const open = incidents.length - counts.rezolvate;
  const visible = sortByPriority(filterIncidents(incidents, filter));

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 px-4 pb-3 pt-4">
        <div>
          <h2 className="font-sign text-2xl font-bold tracking-wide">
            {open === 1 ? "1 incident deschis" : `${open} incidente deschise`}
          </h2>
          <p className={`text-sm ${counts.decizie > 0 ? "font-semibold text-decision" : "text-fg-muted"}`}>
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
                className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors duration-200 ${
                  active
                    ? "border-accent/55 bg-accent/12 text-accent-strong shadow-[0_0_16px_-6px_rgb(62_224_255/0.6)]"
                    : "border-hairline-strong bg-white/[0.03] text-fg-muted hover:border-accent/40 hover:text-fg"
                }`}
              >
                {item.label}
                <span
                  className={`tabular-nums ${
                    item.id === "decizie" && counts.decizie > 0 ? "text-decision" : active ? "text-accent-strong" : "text-fg-subtle"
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
        <p className="px-4 py-6 text-sm text-fg-muted">{EMPTY_MESSAGE[filter]}</p>
      ) : (
        <ul aria-label="Incidente" className="space-y-1.5 px-2 pb-2 lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
          {visible.map((incident) => (
            <IncidentRow
              key={incident.id}
              incident={incident}
              selected={incident.id === selectedId}
              isNew={newIds.has(incident.id)}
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
  now: number | null;
  onSelect: (incidentId: string) => void;
}

function IncidentRow({ incident, selected, isNew, now, onSelect }: IncidentRowProps) {
  const done = incident.status === "rezolvat";
  const awaiting = incident.status === "analizat";
  const severity = incident.triage?.severity ?? null;
  const critical = severity === "critica" && !done;
  const barColor = done ? "var(--color-done)" : severity ? SEVERITY_COLOR[severity] : "var(--color-low)";
  const reported = incident.history[0]?.at;
  const elapsed = now !== null && isOpen(incident) ? elapsedSinceReport(incident, now) : null;
  const title = incident.triage?.type ?? "Incident nou";

  const state = selected
    ? "border-accent/50 bg-accent/[0.08] shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_0_0_1px_rgb(62_224_255/0.12),0_12px_30px_-18px_rgb(62_224_255/0.7)]"
    : isNew
      ? "border-medium/35 bg-medium/[0.08]"
      : critical
        ? "border-critical/20 bg-critical/[0.05] hover:border-critical/40"
        : "border-transparent hover:border-hairline-strong hover:bg-white/[0.04]";

  return (
    <li className={isNew ? "ds-enter" : undefined}>
      <button
        type="button"
        aria-pressed={selected}
        aria-label={`${title}, ${zoneName(incident.zoneId)}, ${STATUS_LABEL[incident.status]}${isNew ? ", nou" : ""}`}
        onClick={() => onSelect(incident.id)}
        className={`relative flex w-full gap-3 overflow-hidden rounded-[var(--radius-card)] border py-3 pl-4 pr-3 text-left transition-[background-color,border-color,box-shadow] duration-200 ${state}`}
      >
        <span
          aria-hidden
          className="absolute inset-y-2 left-0 w-[3px] rounded-r-full"
          style={{ background: barColor, boxShadow: done ? undefined : `0 0 12px ${barColor}` }}
        />
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-3">
            <span className={`min-w-0 font-semibold ${done ? "text-fg-muted" : "text-fg"}`}>{title}</span>
            <span className="shrink-0 text-xs tabular-nums text-fg-subtle">
              {reported ? formatTime(reported) : "–"}
              {elapsed !== null && <span className="block text-right">{formatDuration(elapsed)}</span>}
            </span>
          </span>
          <span className="block truncate text-sm text-fg-muted">{zoneName(incident.zoneId)}</span>
          <span className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            {isNew && <Badge tone="info">Nou</Badge>}
            {critical && <Badge tone="critical">{SEVERITY_LABEL.critica}</Badge>}
            <span className={awaiting ? "font-semibold text-decision" : done ? "text-done" : "text-fg-muted"}>
              {STATUS_LABEL[incident.status]}
            </span>
          </span>
        </span>
      </button>
    </li>
  );
}
