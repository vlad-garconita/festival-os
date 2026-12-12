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
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 id="team-overview-title" className="text-sm font-semibold uppercase tracking-wider">
          Echipe
        </h2>
        <p className="text-xs text-muted">
          {teams.length === 0 ? "Nicio echipă configurată" : `${free} libere din ${teams.length}`}
        </p>
      </div>

      {teams.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-x-6 gap-y-3">
          {departments.map(([departmentId, members]) => {
            const freeInDepartment = members.filter((team) => !workload.get(team.id)?.busy).length;
            return (
              <div key={departmentId}>
                <h3 className="flex items-baseline justify-between border-b border-line pb-1 text-xs">
                  <span className="font-semibold text-ink">{departmentName(departmentId)}</span>
                  <span className={freeInDepartment === 0 ? "text-high" : "text-muted"}>
                    {freeInDepartment}/{members.length} libere
                  </span>
                </h3>
                <ul className="mt-1 space-y-0.5">
                  {members.map((team) => {
                    const entry = workload.get(team.id);
                    const current = entry?.activeIncidentIds[0] ? incidentById.get(entry.activeIncidentIds[0]) : undefined;
                    const extra = (entry?.activeIncidentIds.length ?? 0) - 1;
                    return (
                      <li key={team.id} className="flex min-h-7 items-center gap-2 text-sm">
                        <span
                          aria-hidden
                          className={`size-2 shrink-0 rounded-full ${entry?.busy ? "bg-high" : "bg-done"}`}
                        />
                        <span className="shrink-0 font-medium">{team.name}</span>
                        {current ? (
                          <button
                            type="button"
                            onClick={() => onSelectIncident(current.id)}
                            aria-pressed={current.id === selectedId}
                            aria-label={`${team.name}: ${ASSIGNMENT_LABEL[current.status] ?? "ocupată"}, ${
                              current.triage?.type ?? "incident"
                            }, ${zoneName(current.zoneId)}. Deschide incidentul`}
                            className={`min-w-0 truncate rounded px-1.5 py-0.5 text-left text-xs hover:bg-raised ${
                              current.id === selectedId ? "bg-raised text-ink" : "text-muted"
                            }`}
                          >
                            <span className="text-high">{ASSIGNMENT_LABEL[current.status] ?? "Ocupată"}</span>
                            {" · "}
                            {current.triage?.type ?? "Incident"}, {zoneName(current.zoneId)}
                            {extra > 0 && ` (+${extra})`}
                          </button>
                        ) : (
                          <span className="min-w-0 truncate text-xs text-muted">Liberă · {zoneName(team.zoneId)}</span>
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
