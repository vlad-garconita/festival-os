import { StatusDot } from "@/components/ui/status-dot";
import { surfaceClass } from "@/components/ui/surface";
import { departmentName, zoneName } from "@/lib/labels";
import type { Incident, Team } from "@/lib/types";
import { teamWorkload, teamsByDepartment } from "./metrics";

interface TeamOverviewProps {
  teams: readonly Team[];
  incidents: readonly Incident[];
  selectedId: string | null;
  onSelectIncident: (incidentId: string) => void;
}

const ASSIGNMENT_LABEL: Partial<Record<Incident["status"], string>> = {
  aprobat: "Trimisă",
  in_lucru: "În intervenție",
};

export function TeamOverview({ teams, incidents, selectedId, onSelectIncident }: TeamOverviewProps) {
  const workload = new Map(teamWorkload(teams, incidents).map((entry) => [entry.team.id, entry]));
  const incidentById = new Map(incidents.map((incident) => [incident.id, incident]));
  const departments = [...teamsByDepartment(teams)];
  const free = [...workload.values()].filter((entry) => !entry.busy).length;

  return (
    <section aria-labelledby="team-overview-title" className="px-4 py-3">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="team-overview-title" className="text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-fg-muted">
          Echipe
        </h2>
        <p className="text-xs text-fg-subtle">
          {teams.length === 0 ? "Nicio echipă configurată" : `${free} libere din ${teams.length}`}
        </p>
      </div>

      {teams.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
          {departments.map(([departmentId, members]) => {
            const freeInDepartment = members.filter((team) => !workload.get(team.id)?.busy).length;
            return (
              <div key={departmentId} className={`${surfaceClass("card")} px-3 py-2.5`}>
                <h3 className="flex items-baseline justify-between border-b border-hairline pb-1.5 text-xs">
                  <span className="flex items-center gap-2 font-semibold text-fg">
                    <span aria-hidden className="h-3 w-0.5 rounded-full bg-secondary" />
                    {departmentName(departmentId)}
                  </span>
                  <span className={`tabular-nums ${freeInDepartment === 0 ? "font-semibold text-high" : "text-fg-subtle"}`}>
                    {freeInDepartment}/{members.length} libere
                  </span>
                </h3>
                <ul className="mt-1.5 space-y-0.5">
                  {members.map((team) => {
                    const entry = workload.get(team.id);
                    const current = entry?.activeIncidentIds[0] ? incidentById.get(entry.activeIncidentIds[0]) : undefined;
                    const extra = (entry?.activeIncidentIds.length ?? 0) - 1;
                    return (
                      <li key={team.id} className="flex min-h-7 items-center gap-2 text-sm">
                        <StatusDot tone={entry?.busy ? "high" : "done"} />
                        <span className="shrink-0 font-medium text-fg">{team.name}</span>
                        {current ? (
                          <button
                            type="button"
                            onClick={() => onSelectIncident(current.id)}
                            aria-pressed={current.id === selectedId}
                            aria-label={`${team.name}: ${ASSIGNMENT_LABEL[current.status] ?? "ocupată"}, ${
                              current.triage?.type ?? "incident"
                            }, ${zoneName(current.zoneId)}. Deschide incidentul`}
                            className={`min-w-0 truncate rounded-full border px-2 py-0.5 text-left text-xs transition-colors duration-200 ${
                              current.id === selectedId
                                ? "border-accent/50 bg-accent/10 text-fg"
                                : "border-transparent text-fg-muted hover:border-hairline-strong hover:bg-white/[0.05] hover:text-fg"
                            }`}
                          >
                            <span className="text-high">{ASSIGNMENT_LABEL[current.status] ?? "Ocupată"}</span>
                            {" · "}
                            {current.triage?.type ?? "Incident"}, {zoneName(current.zoneId)}
                            {extra > 0 && ` (+${extra})`}
                          </button>
                        ) : (
                          <span className="min-w-0 truncate text-xs text-fg-subtle">Liberă · {zoneName(team.zoneId)}</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
