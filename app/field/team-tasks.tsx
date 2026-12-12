"use client";

import { useState } from "react";
import { useFieldSession } from "@/lib/field/session";
import { useIncidents } from "@/lib/incident-store";
import { TaskCard } from "./_components/task-card";

export function TeamTasks() {
  const { team } = useFieldSession();
  const { incidents } = useIncidents();
  const [showDone, setShowDone] = useState(false);

  const tasks = incidents.filter((incident) => incident.teamId === team?.id);
  // Întâi ce e în lucru, apoi ce abia a sosit.
  const active = tasks
    .filter((task) => task.status === "in_lucru" || task.status === "aprobat")
    .sort((a, b) => (a.status === b.status ? 0 : a.status === "in_lucru" ? -1 : 1));
  const done = tasks.filter((task) => task.status === "rezolvat");

  return (
    <main>
      <h1 className="font-sign text-4xl font-bold">Sarcinile echipei</h1>
      <p className="mt-1 text-sm text-muted">{team?.name}</p>

      {active.length === 0 && (
        <p className="mt-6 leading-relaxed text-muted">
          Nicio sarcină acum. Când managerul aprobă o intervenție pentru echipa ta, apare aici.
        </p>
      )}

      <div className="mt-5 space-y-4">
        {active.map((task) => (
          <TaskCard key={task.id} task={task} />
        ))}
      </div>

      {done.length > 0 && (
        <section className="mt-8">
          <button
            type="button"
            onClick={() => setShowDone((value) => !value)}
            aria-expanded={showDone}
            className="flex w-full items-center justify-between py-2 text-left font-semibold text-muted"
          >
            Rezolvate ({done.length})
            <span aria-hidden>{showDone ? "−" : "+"}</span>
          </button>
          {showDone && (
            <div className="mt-2 space-y-3">
              {done.map((task) => (
                <TaskCard key={task.id} task={task} compact />
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
