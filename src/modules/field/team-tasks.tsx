"use client";

import { useState } from "react";
import { TEAMS } from "@/lib/festival";
import { SEVERITY_COLOR, SEVERITY_LABEL, STATUS_LABEL, zoneName } from "@/lib/labels";
import { useIncidents } from "@/modules/data/incident-store";

export function TeamTasks() {
  const { incidents, setTeamStatus } = useIncidents();
  const [teamId, setTeamId] = useState(TEAMS[0].id);
  const tasks = incidents.filter((incident) => incident.teamId === teamId);

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-5 py-6">
      <h1 className="font-sign text-4xl font-bold">Sarcinile echipei</h1>
      <label className="mt-4 block text-sm">
        <span className="text-muted">Echipa ta</span>
        <select
          value={teamId}
          onChange={(event) => setTeamId(event.target.value)}
          className="mt-1 w-full rounded border border-line bg-raised px-3 py-3 text-base text-ink"
        >
          {TEAMS.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </select>
      </label>

      {tasks.length === 0 && (
        <p className="mt-8 leading-relaxed text-muted">
          Nicio sarcină acum. Când managerul aprobă o intervenție pentru echipa ta, apare aici.
        </p>
      )}

      <ul className="mt-6 divide-y divide-line">
        {tasks.map((task) => (
          <li key={task.id} className="space-y-3 py-5">
            <div>
              <h2 className="text-lg font-semibold">{task.triage?.type ?? "Incident"}</h2>
              <p className="text-sm text-muted">
                {zoneName(task.zoneId)}
                {task.triage && (
                  <>
                    , severitate{" "}
                    <span style={{ color: SEVERITY_COLOR[task.triage.severity] }}>
                      {SEVERITY_LABEL[task.triage.severity].toLowerCase()}
                    </span>
                  </>
                )}
              </p>
            </div>
            <p className="leading-relaxed">{task.description}</p>
            {task.triage && (
              <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed marker:text-muted">
                {task.triage.actions.map((action) => (
                  <li key={action}>{action}</li>
                ))}
              </ul>
            )}
            {task.status === "aprobat" && (
              <button
                type="button"
                onClick={() => setTeamStatus(task.id, "in_lucru")}
                className="w-full rounded bg-ink px-4 py-3.5 font-semibold text-night"
              >
                Începe intervenția
              </button>
            )}
            {task.status === "in_lucru" && (
              <button
                type="button"
                onClick={() => setTeamStatus(task.id, "rezolvat")}
                className="w-full rounded bg-done px-4 py-3.5 font-semibold text-night"
              >
                Marchează rezolvat
              </button>
            )}
            {task.status === "rezolvat" && <p className="font-semibold text-done">{STATUS_LABEL.rezolvat}</p>}
          </li>
        ))}
      </ul>
    </main>
  );
}
