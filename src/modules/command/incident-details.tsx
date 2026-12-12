"use client";

import { useState } from "react";
import { TEAMS } from "@/lib/festival";
import {
  SEVERITY_COLOR,
  SEVERITY_LABEL,
  STATUS_LABEL,
  departmentName,
  formatTime,
  teamName,
  zoneName,
} from "@/lib/labels";
import type { Incident } from "@/lib/types";
import { useIncidents } from "@/modules/data/incident-store";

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
          <label className="block text-sm">
            <span className="text-muted">Echipa care intervine</span>
            <select
              value={teamId}
              onChange={(event) => setTeamId(event.target.value)}
              className="mt-1 w-full rounded border border-line bg-raised px-3 py-2.5 text-ink"
            >
              {TEAMS.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}, {zoneName(team.zoneId)}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="w-full rounded bg-gold px-4 py-3 font-semibold text-night hover:bg-gold-bright">
            Aprobă și trimite echipa
          </button>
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
                {entry.status === "raportat" ? "Raportat" : entry.status === "analizat" ? "Analizat" : STATUS_LABEL[entry.status]}
                <span className="text-muted"> de {entry.actor}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
