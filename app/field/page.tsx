"use client";

import Link from "next/link";
import { scanReasonFor } from "@/lib/bracelets";
import { useFieldSession } from "@/lib/field/session";
import { useNotifications } from "@/lib/field/notifications";
import { useFieldSync } from "@/lib/field/sync";
import { openIncidents } from "@/lib/field/open-incidents";
import { useIncidents } from "@/lib/incident-store";
import { FESTIVAL } from "@/lib/mock-data";
import { HISTORY_LABEL, SEVERITY_COLOR, formatTime, zoneName } from "@/lib/labels";
import { TaskCard } from "./_components/task-card";
import { GlassCard } from "./_components/ui/glass-card";
import { MagneticLink } from "./_components/ui/magnetic-button";
import { StatusIndicator } from "./_components/ui/status-indicator";

function greeting() {
  const hour = Number(new Intl.DateTimeFormat("ro-RO", { hour: "numeric", hour12: false, timeZone: "Europe/Bucharest" }).format(new Date()));
  if (hour < 12) return "Bună dimineața";
  if (hour < 18) return "Bună ziua";
  return "Bună seara";
}

export default function FieldHome() {
  const { session, team, title, isManager } = useFieldSession();
  const { notifications, unreadCount } = useNotifications();
  const { incidents } = useIncidents();
  const { online, pending, myReportIds } = useFieldSync();

  const mine = incidents.filter((incident) => team !== null && incident.teamId === team.id);
  const active = mine.filter((incident) => incident.status === "aprobat" || incident.status === "in_lucru");
  const done = mine.filter((incident) => incident.status === "rezolvat");
  const open = openIncidents(incidents);
  const toApprove = open.filter((incident) => incident.status === "analizat" && incident.triage?.departmentId === session?.departmentId);
  const critical = openIncidents(incidents, true);
  // Alerte relevante pentru mine: incidente critice deschise în zona postului meu sau trimise echipei mele.
  const urgent = critical.filter((incident) => (team ? incident.zoneId === team.zoneId || incident.teamId === team.id : incident.triage?.departmentId === session?.departmentId));

  const relevant = incidents.filter((incident) => (team ? incident.teamId === team.id : incident.triage?.departmentId === session?.departmentId) || myReportIds.includes(incident.id));
  const activity = relevant
    .flatMap((incident) => incident.history.map((entry) => ({ incident, entry })))
    .sort((a, b) => b.entry.at.localeCompare(a.entry.at))
    .slice(0, 5);

  return (
    <main className="stagger space-y-5">
      <section>
        <p className="eyebrow">{greeting()}</p>
        <h1 className="mt-1 font-sign text-5xl font-extrabold leading-none text-holo">{session?.name.split(" ")[0]}</h1>
        {!team && session && <p className="mt-2 text-sm text-muted">{title}</p>}
        {team && (
          <p className="mt-2 text-sm text-muted">
            {title} · {team.name} · post la <span className="text-ink">{zoneName(team.zoneId)}</span>
          </p>
        )}
      </section>

      <GlassCard depth="panel" className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="eyebrow">Festival live</p>
            <p className="mt-1 font-sign text-2xl font-bold">{FESTIVAL.name}</p>
            <p className="text-sm text-muted">
              {FESTIVAL.day} · {FESTIVAL.capacity.toLocaleString("ro-RO")} participanți
            </p>
          </div>
          <StatusIndicator
            live
            color={online ? "var(--color-done)" : "var(--color-high)"}
            label={online ? "Conectat" : "Offline"}
            className="shrink-0 whitespace-nowrap text-xs font-bold uppercase tracking-wider"
          />
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2">
          {isManager ? (
            <Metric href="/field/manager" value={toApprove.length} label="De aprobat" color="var(--cyan)" />
          ) : (
            <Metric href="/field/tasks" value={active.length} label="Sarcinile mele" color="var(--cyan)" />
          )}
          <Metric href="/field/incidents" value={open.length} label="Incidente deschise" color="var(--color-medium)" />
          <Metric href="/field/incidents?filtru=critice" value={critical.length} label="Critice" color="var(--color-critical)" />
        </div>
      </GlassCard>

      {!online && (
        <GlassCard depth="card" glow="var(--color-high)" className="p-4 text-sm leading-relaxed">
          Ești offline. Poți raporta și răspunde la sarcini în continuare: totul rămâne pe telefon și pleacă singur când revine conexiunea. Până atunci, centrul de comandă nu vede nimic din ele.
        </GlassCard>
      )}

      <MagneticLink href="/field/report" variant="primary" block strength={0.15} className="neon-ring min-h-24! justify-between! rounded-[24px]! px-6! py-5!">
        <span className="text-left">
          <span className="block pt-1 font-sign text-[28px] font-extrabold uppercase leading-[1.05] tracking-wide">Raportează incident</span>
          <span className="mt-1 block text-sm font-semibold">Sub 30 de secunde · merge și offline</span>
        </span>
        <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-black/20 text-3xl font-light">
          +
        </span>
      </MagneticLink>

      {scanReasonFor(session?.departmentId) && (
        <MagneticLink href="/field/scan" variant="secondary" block>
          Scanează brățara unui vizitator
        </MagneticLink>
      )}

      <nav aria-label="Acțiuni rapide" className={`grid gap-2 ${isManager ? "grid-cols-4" : "grid-cols-3"}`}>
        {[
          ...(isManager ? [{ href: "/field/team", label: "Echipele", value: null }] : []),
          { href: "/field/notifications", label: "Alerte", value: unreadCount },
          { href: "/field/map", label: "Hartă", value: null },
          isManager ? { href: "/field/manager", label: "Aprobări", value: toApprove.length } : { href: "/field/team", label: "Echipa", value: null },
        ].map((item) => (
          <Link key={item.href} href={item.href} className="glass-float lift flex flex-col items-center gap-1 rounded-2xl px-1 py-3 text-center text-[12px] font-semibold">
            <span className="font-sign text-2xl font-extrabold leading-none text-[var(--cyan)]">{item.value ?? "→"}</span>
            {item.label}
          </Link>
        ))}
      </nav>

      {notifications.filter((item) => item.urgent).slice(0, 1).map((item) => (
        <Link key={item.id} href={item.href} className="block">
          <GlassCard depth="card" glow="var(--color-critical)" className="p-4">
            <p className="text-[12px] font-bold uppercase tracking-wider text-critical">Notificare urgentă</p>
            <p className="mt-1 font-semibold">{item.title}</p>
            <p className="text-sm text-muted">{item.body}</p>
          </GlassCard>
        </Link>
      ))}

      {urgent.length > 0 && (
        <section aria-label="Alerte urgente" className="space-y-2">
          {urgent.map((incident) => (
            <GlassCard key={incident.id} depth="card" glow="var(--color-critical)" className="flex items-center gap-3 p-4">
              <StatusIndicator live color="var(--color-critical)" label="" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-critical">Alertă critică · {zoneName(incident.zoneId)}</p>
                <p className="truncate text-sm">{incident.triage?.summary ?? incident.description}</p>
              </div>
            </GlassCard>
          ))}
        </section>
      )}

      {!isManager && (
        <section>
          <div className="flex items-baseline justify-between">
            <h2 className="font-sign text-2xl font-bold">Sarcini active</h2>
            <Link href="/field/tasks" className="text-sm font-semibold text-[var(--cyan)]">
              Toate ({active.length + done.length}) →
            </Link>
          </div>
          {active.length === 0 ? (
            <GlassCard depth="card" className="mt-3 p-5 text-sm leading-relaxed text-muted">
              Nicio sarcină acum. Când echipa ta primește o intervenție, apare aici.
            </GlassCard>
          ) : (
            <div className="mt-3 space-y-3">
              {active.slice(0, 2).map((task) => (
                <TaskCard key={task.id} task={task} view="assigned" compact />
              ))}
            </div>
          )}
        </section>
      )}

      <section>
        <div className="flex items-baseline justify-between">
          <h2 className="font-sign text-2xl font-bold">Activitate recentă</h2>
          <Link href="/field/reports" className="text-sm font-semibold text-[var(--cyan)]">
            Rapoartele mele →
          </Link>
        </div>
        <GlassCard depth="card" className="mt-3 p-2">
          {activity.length === 0 && pending.length === 0 ? (
            <p className="p-3 text-sm text-muted">Nimic încă în tura asta.</p>
          ) : (
            <ol>
              {pending.slice(0, 2).map((item) => (
                <li key={item.id} className="flex items-center gap-3 rounded-xl px-3 py-2.5">
                  <span aria-hidden className="status-dot status-dot--live" style={{ ["--dot" as string]: "var(--color-high)" }} />
                  <span className="min-w-0 flex-1 truncate text-sm">Raport salvat pe telefon · {zoneName(item.zoneId)}</span>
                  <span className="text-xs text-muted">{formatTime(item.reportedAt)}</span>
                </li>
              ))}
              {activity.map(({ incident, entry }) => (
                <li key={`${incident.id}-${entry.at}-${entry.status}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5">
                  <span
                    aria-hidden
                    className="status-dot"
                    style={{ ["--dot" as string]: incident.triage ? SEVERITY_COLOR[incident.triage.severity] : "var(--color-low)" }}
                  />
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {HISTORY_LABEL[entry.status]} · {incident.triage?.type ?? zoneName(incident.zoneId)}
                  </span>
                  <span className="text-xs text-muted">{formatTime(entry.at)}</span>
                </li>
              ))}
            </ol>
          )}
        </GlassCard>
      </section>
    </main>
  );
}

function Metric({ href, value, label, color }: { href: string; value: number; label: string; color: string }) {
  return (
    <Link href={href} className="lift rounded-2xl border border-white/10 bg-black/25 px-2 py-3 active:scale-[0.97] active:bg-white/10 min-[360px]:px-3">
      <p className="font-sign text-4xl font-extrabold leading-none" style={{ color, textShadow: `0 0 24px ${color}` }}>
        {value}
      </p>
      <p className="keep-words mt-1 text-[12px] leading-tight text-muted">{label}</p>
    </Link>
  );
}
