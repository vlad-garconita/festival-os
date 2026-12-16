"use client";

import { DEPARTMENTS } from "@/lib/mock-data";
import type { DepartmentId, Incident } from "@/lib/types";
import { awaitsDecision, countLevels, inDepartment, isFiltering, LEVELS, NO_FILTER, type Level, type MapFilter } from "./groups";
import { LevelMark } from "./incident-bubble";

const PLURAL: Record<Level, string> = { critica: "Critice", ridicata: "Ridicate", neanalizat: "Neanalizate", medie: "Medii", scazuta: "Scăzute" };

const CHIP = "flex h-8 shrink-0 items-center gap-1.5 rounded-md px-1.5 text-xs font-semibold transition-colors";

/** Ce incidente se văd pe hartă. Contoarele rămân la vedere și când nivelul lor e ascuns. */
export function MapFilters({ incidents, filter, onChange, compact }: {
  /** incidentele deschise, nefiltrate */
  incidents: readonly Incident[];
  filter: MapFilter;
  onChange: (filter: MapFilter) => void;
  compact: boolean;
}) {
  const inScope = incidents.filter((incident) => inDepartment(incident, filter.departmentId));
  const waiting = inScope.filter(awaitsDecision).length;
  const counts = countLevels(filter.decision ? inScope.filter(awaitsDecision) : inScope);
  const toggle = (level: Level) =>
    onChange({ ...filter, levels: filter.levels.includes(level) ? filter.levels.filter((item) => item !== level) : [...filter.levels, level] });

  return (
    <div
      role="group"
      aria-label="Filtrează incidentele de pe hartă"
      className="pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg border border-line bg-[var(--map-panel,var(--color-surface))] p-0.5 shadow-xl"
    >
      {(waiting > 0 || filter.decision) && (
        <button
          type="button"
          aria-pressed={filter.decision}
          aria-label={`Așteaptă decizia: ${waiting}`}
          title="Arată doar ce așteaptă decizia"
          onClick={() => onChange({ ...filter, decision: !filter.decision })}
          className={`${CHIP} text-accent ${filter.decision ? "bg-raised ring-1 ring-accent" : "hover:bg-raised"}`}
        >
          De decis
          <span className="tabular-nums">{waiting}</span>
        </button>
      )}
      {LEVELS.map((level) => {
        const active = filter.levels.includes(level);
        return (
          <button
            key={level}
            type="button"
            aria-pressed={active}
            aria-label={`${PLURAL[level]}: ${counts[level]}`}
            title={`Arată doar: ${PLURAL[level].toLowerCase()}`}
            onClick={() => toggle(level)}
            className={`${CHIP} ${active ? "bg-raised text-ink ring-1 ring-accent" : "text-muted hover:bg-raised hover:text-ink"} ${counts[level] === 0 && !active ? "opacity-50" : ""}`}
          >
            <LevelMark level={level} />
            {!compact && <span className="hidden @7xl:inline">{PLURAL[level]}</span>}
            <span className={`tabular-nums ${level === "critica" && counts.critica > 0 ? "text-critical" : "text-ink"}`}>{counts[level]}</span>
          </button>
        );
      })}
      <select
        aria-label="Departament"
        value={filter.departmentId ?? ""}
        onChange={(event) => onChange({ ...filter, departmentId: (event.target.value || null) as DepartmentId | null })}
        className={`h-8 shrink-0 rounded-md border-l border-line bg-[var(--map-panel,var(--color-surface))] px-1.5 text-xs font-semibold ${filter.departmentId ? "text-accent" : "text-muted"}`}
      >
        <option value="">{compact ? "Dept." : "Departament"}</option>
        {DEPARTMENTS.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
      {isFiltering(filter) && (
        <button type="button" onClick={() => onChange(NO_FILTER)} className={`${CHIP} text-accent hover:bg-raised`}>
          Arată tot
        </button>
      )}
    </div>
  );
}
