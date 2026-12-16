"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { FilterChip } from "@/components/ui/filter-chips";
import { SEVERITY_COLOR, SEVERITY_LABEL, STATUS_LABEL, formatTime, zoneName } from "@/lib/labels";
import { eventsByIncident, isActive, isUncovered } from "@/lib/dispatch/crews";
import { escalationOf } from "@/lib/hierarchy";
import { useOpsEvents } from "@/lib/field/events";
import { incidentCount, matchesFilter, NO_FILTER, type MapFilter } from "@/components/map-3d/groups";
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
  /** filtrul hărții: lista arată aceleași incidente */
  mapFilter: MapFilter;
  onMapFilterChange: (filter: MapFilter) => void;
}

const FILTERS: { id: IncidentFilter; label: string }[] = [
  { id: "deschise", label: "Deschise" },
  { id: "decizie", label: "Așteaptă decizia" },
  { id: "noi", label: "Noi" },
  { id: "in_lucru", label: "În lucru" },
  { id: "rezolvate", label: "Rezolvate" },
];

const EMPTY_MESSAGE: Record<IncidentFilter, string> = {
  deschise: "Niciun incident deschis.",
  decizie: "Nicio decizie în așteptare.",
  noi: "Niciun raport nou de analizat.",
  in_lucru: "Nicio intervenție în desfășurare.",
  rezolvate: "Niciun incident rezolvat încă.",
};

export function IncidentList({ incidents, selectedId, onSelect, newIds, now, mapFilter, onMapFilterChange }: IncidentListProps) {
  const [ownFilter, setOwnFilter] = useState<IncidentFilter>("deschise");
  // „Așteaptă decizia” e comun cu harta; restul filtrelor sunt doar ale listei.
  const filter = mapFilter.decision ? "decizie" : ownFilter;
  const { events } = useOpsEvents();
  const counts = countByFilter(incidents);
  const open = counts.deschise;
  const log = eventsByIncident(events);
  const onMap = incidents.filter((incident) => matchesFilter(incident, mapFilter));
  const visible = sortByPriority(filterIncidents(onMap, filter));
  const hidden = filterIncidents(incidents, filter).length - visible.length;

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-3 px-4 pb-3 pt-4">
        <div>
          <h2 className="font-sign text-2xl font-bold tracking-wide">
            {open === 1 ? "1 incident deschis" : open % 100 > 0 && open % 100 < 20 || open === 0 ? `${open} incidente deschise` : `${open} de incidente deschise`}
          </h2>
        </div>
        <div role="group" aria-label="Filtrează incidentele" className="flex flex-wrap gap-1.5">
          {FILTERS.map((item) => (
            <FilterChip
              key={item.id}
              label={item.label}
              count={counts[item.id]}
              active={item.id === filter}
              highlight={item.id === "decizie" && counts.decizie > 0}
              onClick={() => {
                const decision = item.id === "decizie";
                if (!decision) setOwnFilter(item.id);
                if (decision !== mapFilter.decision) onMapFilterChange({ ...mapFilter, decision });
              }}
            />
          ))}
        </div>
        {hidden > 0 && (
          <p className="flex items-center justify-between gap-2 text-xs text-fg-muted">
            Filtrul hărții ascunde {incidentCount(hidden)}.
            <button type="button" onClick={() => onMapFilterChange({ ...NO_FILTER, decision: mapFilter.decision })} className="font-semibold text-accent underline-offset-2 hover:underline">
              Arată tot
            </button>
          </p>
        )}
      </div>

      {visible.length === 0 ? (
        <p className="px-4 py-6 text-sm text-fg-muted">{hidden > 0 ? "Niciun incident pentru filtrul ales." : EMPTY_MESSAGE[filter]}</p>
      ) : (
        <ul aria-label="Incidente" className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-2 pb-2">
          {visible.map((incident) => (
            <IncidentRow
              key={incident.id}
              incident={incident}
              selected={incident.id === selectedId}
              isNew={newIds.has(incident.id)}
              refused={isActive(incident) && isUncovered(incident, log.get(incident.id))}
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
  /** critic, iar echipele trimise au răspuns că nu pot */
  refused: boolean;
  escalated: boolean;
  now: number | null;
  onSelect: (incidentId: string) => void;
}

function IncidentRow({ incident, selected, isNew, refused, escalated, now, onSelect }: IncidentRowProps) {
  const done = incident.status === "rezolvat";
  const awaiting = incident.status === "analizat";
  const severity = incident.triage?.severity ?? null;
  const critical = severity === "critica" && !done;
  const barColor = done ? "var(--color-done)" : severity ? SEVERITY_COLOR[severity] : "var(--color-low)";
  const reported = incident.history[0]?.at;
  const elapsed = now !== null && isOpen(incident) ? elapsedSinceReport(incident, now) : null;
  const title = incident.triage?.type ?? "Incident nou";

  const state = selected
    ? "border-accent/50 bg-accent/[0.08] shadow-[inset_0_1px_0_rgb(255_255_255/0.06),0_0_0_1px_rgb(57_230_255/0.12),0_12px_30px_-18px_rgb(57_230_255/0.7)]"
    : isNew
      ? "border-medium/35 bg-medium/[0.08]"
      : critical
        ? "border-critical/20 bg-critical/[0.05] hover:border-critical/40"
        : "border-transparent hover:border-hairline-strong hover:bg-white/[0.04]";

  return (
    <li className={`[contain-intrinsic-size:auto_6rem] [content-visibility:auto] ${isNew ? "ds-enter" : ""}`}>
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
            <span className={refused ? "font-semibold text-critical" : awaiting ? "font-semibold text-accent" : done ? "text-done" : "text-fg-muted"}>
              {refused ? "Echipa nu poate" : STATUS_LABEL[incident.status]}
            </span>
            {escalated && <Badge tone="high">Urcat la director</Badge>}
          </span>
        </span>
      </button>
    </li>
  );
}
