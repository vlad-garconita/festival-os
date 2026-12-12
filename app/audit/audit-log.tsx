"use client";

import { useState } from "react";
import { FilterChip } from "@/components/ui/filter-chips";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import { surfaceClass } from "@/components/ui/surface";
import { useIncidents } from "@/lib/incident-store";
import { HISTORY_LABEL, formatTime, zoneName } from "@/lib/labels";
import { TEAMS } from "@/lib/mock-data";
import type { HistoryEntry, Incident } from "@/lib/types";

/** Cine a făcut acțiunea: AI-ul, managerul, o echipă de intervenție sau personalul din teren care a raportat. */
type ActorKind = "ai" | "manager" | "echipa" | "teren";

const ACTOR: Record<ActorKind, { label: string; tone: StatusTone; text: string }> = {
  ai: { label: "AI", tone: "ai", text: "text-ai-text" },
  manager: { label: "Manager", tone: "accent", text: "text-accent" },
  echipa: { label: "Echipe", tone: "secondary", text: "text-fg" },
  teren: { label: "Teren", tone: "low", text: "text-fg" },
};

const ACTOR_FILTERS: ("toate" | ActorKind)[] = ["toate", "ai", "manager", "echipa", "teren"];

const TEAM_NAMES = new Set(TEAMS.map((team) => team.name));

// Baza de date scrie „AI” sau „Manager”; istoricul poate înlocui „Manager” cu cine a decis
// (ex. „Director operațional”, numele managerului din Field App). Aprobarea și analiza
// făcută de un om țin mereu de nivelul de decizie, oricum s-ar numi cel care a decis.
function actorKind({ actor, status }: HistoryEntry): ActorKind {
  if (actor === "AI" || actor.startsWith("AI ·") || actor.startsWith("Sistem ·")) return "ai";
  if (actor === "Manager" || status === "aprobat" || status === "analizat") return "manager";
  if (TEAM_NAMES.has(actor)) return "echipa";
  return "teren";
}

type Entry = HistoryEntry & { incident: Incident; kind: ActorKind };

const CELL = "block md:table-cell md:py-3 md:pr-4 md:align-middle";

export function AuditLog() {
  const { incidents } = useIncidents();
  const [filter, setFilter] = useState<"toate" | ActorKind>("toate");

  const entries: Entry[] = incidents
    .flatMap((incident) => incident.history.map((entry) => ({ ...entry, incident, kind: actorKind(entry) })))
    .reverse()
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const visible = filter === "toate" ? entries : entries.filter((entry) => entry.kind === filter);

  // Grupare cronologică pe ore (în fusul orar al festivalului, ca ora afișată).
  const groups: { hour: string; items: Entry[] }[] = [];
  for (const entry of visible) {
    const hour = formatTime(entry.at).slice(0, 2);
    const last = groups.at(-1);
    if (last && last.hour === hour) last.items.push(entry);
    else groups.push({ hour, items: [entry] });
  }

  return (
    <main className="ds-scope relative isolate flex-1 px-3 py-6 sm:px-5 sm:py-8" data-density="console">
      <div aria-hidden className="ds-backdrop" />
      <div className="mx-auto w-full max-w-5xl space-y-5">
        <header className="px-1">
          <h1 className="font-sign text-4xl font-bold tracking-wide text-fg">Istoric operațional</h1>
          <p className="mt-2 text-fg-muted">Fiecare decizie și intervenție, cu ora și responsabilul.</p>
        </header>

        <section aria-label="Filtrează după responsabil" className={`${surfaceClass("panel")} flex flex-wrap items-center gap-3 p-4`}>
          <span className="text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-fg-muted">Cine</span>
          <div role="group" aria-label="Responsabil" className="flex flex-wrap gap-1.5">
            {ACTOR_FILTERS.map((id) => (
              <FilterChip
                key={id}
                label={id === "toate" ? "Toate" : ACTOR[id].label}
                count={id === "toate" ? entries.length : entries.filter((entry) => entry.kind === id).length}
                active={filter === id}
                onClick={() => setFilter(id)}
              />
            ))}
          </div>
        </section>

        <section aria-label="Jurnal" className={`${surfaceClass("panel")} overflow-hidden`}>
          {visible.length === 0 ? (
            <p className="p-5 text-fg-muted">Niciun eveniment pentru acest filtru.</p>
          ) : (
            <table role="table" className="block w-full text-left text-sm md:table">
              <thead role="rowgroup" className="hidden border-b border-hairline text-fg-muted md:table-header-group">
                <tr role="row">
                  {["Ora", "Incident", "Zona", "Ce s-a întâmplat", "Cine"].map((label, index) => (
                    <th
                      key={label}
                      role="columnheader"
                      className={`py-3 pr-4 text-[0.6875rem] font-semibold uppercase tracking-[0.12em] ${index === 0 ? "pl-5" : ""}`}
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              {groups.map((group) => (
                <tbody key={group.hour} role="rowgroup" className="block md:table-row-group">
                  <tr role="row" className="block md:table-row">
                    <th
                      role="rowheader"
                      colSpan={5}
                      className="block border-y border-hairline bg-secondary/[0.07] px-5 py-1.5 text-xs font-semibold tabular-nums text-fg-muted md:table-cell"
                    >
                      {group.hour}:00 – {group.hour}:59
                      <span className="font-normal text-fg-subtle">
                        {" "}
                        · {group.items.length === 1 ? "1 eveniment" : `${group.items.length} evenimente`}
                      </span>
                    </th>
                  </tr>
                  {group.items.map((entry) => (
                    <AuditRow key={`${entry.incident.id}-${entry.status}`} entry={entry} />
                  ))}
                </tbody>
              ))}
            </table>
          )}
        </section>
      </div>
    </main>
  );
}

function AuditRow({ entry }: { entry: Entry }) {
  const actor = ACTOR[entry.kind];
  const resolved = entry.status === "rezolvat";
  const decision = entry.status === "aprobat";

  return (
    <tr
      role="row"
      className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-3 gap-y-0.5 border-b border-hairline px-5 py-3 transition-colors duration-200 last:border-b-0 hover:bg-white/[0.03] md:table-row md:p-0"
    >
      <td role="cell" className={`${CELL} row-span-4 pt-0.5 tabular-nums text-fg-subtle md:pl-5`}>
        {formatTime(entry.at)}
      </td>
      <td role="cell" className={`${CELL} font-semibold text-fg`}>
        {entry.incident.triage?.type ?? entry.incident.id}
      </td>
      <td role="cell" className={`${CELL} text-fg-muted md:text-fg`}>
        {zoneName(entry.incident.zoneId)}
      </td>
      <td
        role="cell"
        className={`${CELL} ${resolved ? "font-semibold text-done" : decision ? "font-semibold text-fg" : "text-fg"}`}
      >
        {HISTORY_LABEL[entry.status]}
      </td>
      <td role="cell" className={`${CELL} md:pr-5`}>
        <span className="inline-flex items-center gap-2">
          <StatusDot tone={actor.tone} />
          <span className={`font-medium ${actor.text}`}>{entry.actor}</span>
          {(entry.kind === "echipa" || entry.kind === "teren") && (
            <span className="text-xs text-fg-subtle">{entry.kind === "echipa" ? "echipă" : "teren"}</span>
          )}
        </span>
      </td>
    </tr>
  );
}
