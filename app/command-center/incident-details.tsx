"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { IncidentPhoto } from "@/components/ui/incident-photo";
import { SelectField } from "@/components/ui/select-field";
import { TEAMS } from "@/lib/mock-data";
import {
  HISTORY_LABEL,
  SEVERITY_COLOR,
  SEVERITY_LABEL,
  departmentName,
  formatTime,
  teamName,
  zoneName,
} from "@/lib/labels";
import type { Incident } from "@/lib/types";
import { useIncidents } from "@/lib/incident-store";

export function IncidentDetails({ incident }: { incident: Incident }) {
  const { approve } = useIncidents();
  const { triage } = incident;
  const suggestedTeam = TEAMS.find((team) => team.departmentId === triage?.departmentId);
  const [teamId, setTeamId] = useState(suggestedTeam?.id ?? TEAMS[0].id);

  return (
    <div className="space-y-6 p-5">
      <div>
        <h2 className="font-sign text-3xl font-bold">{triage?.type ?? "Incident nou"}</h2>
        <p className="mt-1 text-sm text-muted">
          {zoneName(incident.zoneId)}, raportat de {incident.reportedBy.toLowerCase()}
        </p>
        <p className="mt-3 leading-relaxed">{incident.description}</p>
        {incident.photoUrl && <IncidentPhoto url={incident.photoUrl} place={zoneName(incident.zoneId)} />}
      </div>

      {triage ? (
        <div>
          <h3 className="font-semibold">Recomandarea AI</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted">{triage.summary}</p>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-muted">Severitate</dt>
              <dd className="font-semibold" style={{ color: SEVERITY_COLOR[triage.severity] }}>
                {SEVERITY_LABEL[triage.severity]}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Departament</dt>
              <dd className="font-semibold">{departmentName(triage.departmentId)}</dd>
            </div>
          </dl>
          <ul className="mt-4 list-disc space-y-1.5 pl-5 text-sm leading-relaxed marker:text-muted">
            {triage.actions.map((action) => (
              <li key={action}>{action}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-muted">AI-ul analizează raportarea.</p>
      )}

      {incident.status === "analizat" ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            approve(incident.id, teamId);
          }}
        >
          <SelectField label="Echipa care intervine" value={teamId} onChange={setTeamId}>
            {TEAMS.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}, {zoneName(team.zoneId)}
              </option>
            ))}
          </SelectField>
          <Button type="submit" variant="decision">
            Aprobă și trimite echipa
          </Button>
        </form>
      ) : (
        incident.teamId && (
          <p className="text-sm">
            <span className="text-muted">Echipa: </span>
            <span className="font-semibold">{teamName(incident.teamId)}</span>
          </p>
        )
      )}

      <div>
        <h3 className="font-semibold">Istoric</h3>
        <ol className="mt-2 space-y-1.5 text-sm">
          {incident.history.map((entry) => (
            <li key={entry.status} className="flex gap-3">
              <time dateTime={entry.at} className="tabular-nums text-muted">
                {formatTime(entry.at)}
              </time>
              <span>
                {HISTORY_LABEL[entry.status]}
                <span className="text-muted"> de {entry.actor}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
