"use client";

import { useState } from "react";
import { claimedBy, lastAnswer, useOpsEvents } from "@/lib/field/events";
import { useFieldSession } from "@/lib/field/session";
import { useIncidents } from "@/lib/incident-store";
import { zoneName } from "@/lib/labels";
import { TaskCard, type TaskView } from "./_components/task-card";
import { GlassCard } from "./_components/ui/glass-card";

const RANK = { critica: 0, ridicata: 1, medie: 2, scazuta: 3 } as const;

export function TeamTasks() {
  const { team } = useFieldSession();
  const { incidents } = useIncidents();
  const { events } = useOpsEvents();
  const [filter, setFilter] = useState<TaskView>("assigned");

  const bySeverity = (a: (typeof incidents)[number], b: (typeof incidents)[number]) =>
    (a.triage ? RANK[a.triage.severity] : 9) - (b.triage ? RANK[b.triage.severity] : 9);

  const mine = incidents.filter((incident) => incident.teamId === team?.id);
  const claimed = incidents.filter((incident) => team && incident.teamId !== team.id && claimedBy(events, incident.id).includes(team.id));
  const assigned = [...mine, ...claimed].filter((task) => task.status === "in_lucru" || task.status === "aprobat").sort(bySeverity);
  // Disponibile: incidente aprobate pentru care echipa mea a primit o cerere de întărire și încă n-a răspuns.
  const available = incidents
    .filter((incident) => {
      if (!team || incident.teamId === team.id || incident.status === "rezolvat") return false;
      const pinged = events.some((e) => e.kind === "ping" && e.incident_id === incident.id && e.team_id === team.id);
      return pinged && !claimedBy(events, incident.id).includes(team.id) && lastAnswer(events, incident.id, team.id) === null;
    })
    .sort(bySeverity);
  const done = [...mine, ...claimed].filter((task) => task.status === "rezolvat");
  const shown = filter === "assigned" ? assigned : filter === "available" ? available : done;

  const tabs: Array<[TaskView, string]> = [
    ["assigned", `Ale mele · ${assigned.length}`],
    ["available", `Disponibile · ${available.length}`],
    ["done", `Gata · ${done.length}`],
  ];

  return (
    <main>
      <p className="eyebrow">{team?.name} · post la {team ? zoneName(team.zoneId) : "—"}</p>
      <h1 className="mt-1 font-sign text-5xl font-extrabold leading-none text-holo">Sarcini</h1>

      <div role="tablist" aria-label="Filtru sarcini" className="glass-float mt-5 grid grid-cols-3 gap-1 rounded-2xl p-1">
        {tabs.map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={filter === value}
            onClick={() => setFilter(value)}
            className={`min-h-11 rounded-xl px-1 text-[13px] font-bold transition-all ${
              filter === value ? "bg-[rgb(57_230_255/0.15)] text-ink shadow-[0_0_20px_-8px_var(--cyan)] ring-1 ring-[rgb(57_230_255/0.5)]" : "text-muted"
            }`}
          >
            {label}
            {value === "available" && available.length > 0 && filter !== value && (
              <span aria-hidden className="ml-1 inline-block size-2 rounded-full bg-[var(--violet)] shadow-[0_0_8px_var(--violet)]" />
            )}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <GlassCard depth="card" className="mt-5 p-5 text-sm leading-relaxed text-muted">
          {filter === "assigned" && "Nicio sarcină activă. Când managerul aprobă o intervenție pentru echipa ta, apare aici."}
          {filter === "available" && "Nicio cerere de întărire. Când o echipă din apropiere are nevoie de sprijin, o poți prelua de aici."}
          {filter === "done" && "Nicio sarcină finalizată încă în tura asta."}
        </GlassCard>
      ) : (
        <div key={filter} className="stagger mt-5 space-y-4">
          {shown.map((task) => (
            <TaskCard key={task.id} task={task} view={filter} compact={filter === "done"} />
          ))}
        </div>
      )}

      <p className="mt-6 text-center text-xs leading-relaxed text-muted">
        Sarcinile vin după aprobarea managerului. AI-ul doar recomandă ce echipe să fie notificate.
      </p>
    </main>
  );
}
