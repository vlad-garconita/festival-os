"use client";

import Link from "next/link";
import { useFieldSession } from "@/lib/field/session";
import { useFieldSync } from "@/lib/field/sync";
import { useIncidents } from "@/lib/incident-store";
import { FESTIVAL } from "@/lib/mock-data";
import { STATUS_LABEL, departmentName, zoneName } from "@/lib/labels";
import { TaskCard } from "./_components/task-card";

function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat("ro-RO", { hour: "numeric", hour12: false, timeZone: "Europe/Bucharest" }).format(new Date()),
  );
  if (hour < 12) return "Bună dimineața";
  if (hour < 18) return "Bună ziua";
  return "Bună seara";
}

export default function FieldHome() {
  const { session, team } = useFieldSession();
  const { incidents } = useIncidents();
  const { online, pending, myReportIds } = useFieldSync();

  const mine = incidents.filter((incident) => incident.teamId === team?.id);
  const active = mine.filter((incident) => incident.status === "aprobat" || incident.status === "in_lucru");
  const done = mine.filter((incident) => incident.status === "rezolvat");
  const myReports = incidents.filter((incident) => myReportIds.includes(incident.id));

  return (
    <main className="space-y-6">
      <section>
        <p className="text-sm text-muted">
          {FESTIVAL.name} · {FESTIVAL.day}
        </p>
        <h1 className="mt-1 font-sign text-4xl font-bold leading-tight">
          {greeting()}, {session?.name.split(" ")[0]}
        </h1>
        {team && (
          <p className="mt-1 text-sm text-muted">
            {departmentName(team.departmentId)} · {team.name} · post la {zoneName(team.zoneId)}
          </p>
        )}
      </section>

      {!online && (
        <p className="rounded-lg border border-high/40 bg-high/10 px-4 py-3 text-sm leading-relaxed">
          Ești offline. Poți raporta în continuare: rapoartele rămân pe telefon și pleacă singure când revine
          conexiunea. Până atunci, centrul de comandă nu le vede.
        </p>
      )}

      <Link
        href="/field/report"
        className="flex items-center justify-between rounded-lg bg-ink px-5 py-5 text-night shadow-lg transition-transform active:scale-[0.98]"
      >
        <span>
          <span className="block font-sign text-3xl font-extrabold leading-none">Raportează incident</span>
          <span className="mt-1 block text-sm font-medium opacity-70">Durează sub 30 de secunde, merge și offline</span>
        </span>
        <span aria-hidden className="text-4xl font-light">+</span>
      </Link>

      <section className="grid grid-cols-3 gap-3 text-center">
        <Stat label="Active" value={active.length} />
        <Stat label="Rezolvate" value={done.length} />
        <Stat label="Pe telefon" value={pending.length} />
      </section>

      <section>
        <div className="flex items-baseline justify-between">
          <h2 className="font-sign text-2xl font-bold">Sarcini active</h2>
          <Link href="/field/tasks" className="text-sm font-semibold text-muted">
            Toate →
          </Link>
        </div>
        {active.length === 0 ? (
          <p className="mt-3 leading-relaxed text-muted">
            Nicio sarcină acum. Când managerul aprobă o intervenție pentru echipa ta, apare aici.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {active.slice(0, 2).map((task) => (
              <TaskCard key={task.id} task={task} compact />
            ))}
          </div>
        )}
      </section>

      <section>
        <div className="flex items-baseline justify-between">
          <h2 className="font-sign text-2xl font-bold">Rapoartele mele</h2>
          <Link href="/field/reports" className="text-sm font-semibold text-muted">
            Istoric →
          </Link>
        </div>
        {myReports.length === 0 && pending.length === 0 ? (
          <p className="mt-3 text-muted">Nu ai raportat nimic în tura asta.</p>
        ) : (
          <ul className="mt-3 divide-y divide-line rounded-lg border border-line bg-surface/80">
            {pending.slice(0, 2).map((item) => (
              <li key={item.id} className="flex justify-between gap-3 px-4 py-3 text-sm">
                <span className="truncate">{zoneName(item.zoneId)}</span>
                <span className="shrink-0 text-high">Salvat pe telefon</span>
              </li>
            ))}
            {myReports.slice(0, 3).map((incident) => (
              <li key={incident.id} className="flex justify-between gap-3 px-4 py-3 text-sm">
                <span className="truncate">{incident.triage?.type ?? zoneName(incident.zoneId)}</span>
                <span className="shrink-0 text-muted">{STATUS_LABEL[incident.status]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border border-line bg-surface/80 px-2 py-3">
      <p className="font-sign text-3xl font-bold">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
