"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { canJoinCall, ROOM_LABEL, roomState } from "@/lib/call/access";
import { callSupported, useIncidentCall, type CallIdentity } from "@/lib/call/use-incident-call";
import { dispatchedTeamIds } from "@/lib/dispatch/plan";
import { useOpsEvents } from "@/lib/field/events";
import { useIncidents } from "@/lib/incident-store";
import { SEVERITY_COLOR, SEVERITY_LABEL, teamName, zoneName } from "@/lib/labels";

function duration(fromIso: string | null, now: number) {
  if (!fromIso) return "00:00";
  const total = Math.max(0, Math.floor((now - Date.parse(fromIso)) / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const CONNECTION_LABEL: Record<string, string> = {
  self: "tu",
  new: "se conectează",
  connecting: "se conectează",
  connected: "conectat",
  disconnected: "reconectare…",
  failed: "legătură căzută",
  closed: "ieșit",
};

export function CallScreen({ incidentId, identity, backHref }: { incidentId: string; identity: CallIdentity | null; backHref: string }) {
  const { incidents, loading } = useIncidents();
  const { events } = useOpsEvents();
  const incident = incidents.find((item) => item.id === incidentId);
  const call = useIncidentCall(incidentId, identity);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!call.notice) return;
    const timer = setTimeout(call.clearNotice, 5000);
    return () => clearTimeout(timer);
  }, [call.notice, call.clearNotice]);

  if (loading) return <p className="p-5 text-muted">Se încarcă incidentul…</p>;
  if (!incident) {
    return (
      <div className="space-y-3 p-5">
        <p>Incidentul {incidentId} nu există sau a fost șters.</p>
        <Link href={backHref} className="underline">Înapoi</Link>
      </div>
    );
  }

  const allowed = identity ? canJoinCall(identity.role, identity.teamId, incident, events) : false;
  const inCall = call.status === "connected" || call.status === "connecting";
  const state = roomState(incident, events, call.participants.length);
  const severity = incident.triage?.severity;
  const color = severity ? SEVERITY_COLOR[severity] : "var(--color-muted)";
  const teams = dispatchedTeamIds(events, incident);
  const joinedTeams = new Set(call.participants.map((item) => item.teamId).filter(Boolean));

  return (
    <div className="mx-auto w-full max-w-md space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link href={backHref} className="text-sm text-muted hover:text-ink">← Înapoi</Link>
        <span className="rounded-full border border-line px-3 py-1 text-xs font-semibold">{ROOM_LABEL[state]}</span>
      </div>

      <section className="rounded-3xl border p-5" style={{ borderColor: color, background: "color-mix(in srgb, var(--color-surface) 82%, transparent)" }}>
        <p className="text-xs uppercase tracking-[0.2em] text-muted">Apel de incident · {incident.id.slice(0, 12)}</p>
        <h1 className="mt-2 font-sign text-4xl font-extrabold leading-none">{incident.triage?.type ?? "Incident"}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          {severity && (
            <span className="rounded-full px-2.5 py-0.5 text-xs font-extrabold uppercase text-night" style={{ background: color }}>
              {SEVERITY_LABEL[severity]}
            </span>
          )}
          <span>{zoneName(incident.zoneId)}</span>
          <span className="text-muted">· {duration(call.startedAt, now)}</span>
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {teams.length === 0 && <span className="text-xs text-muted">Nicio echipă trimisă încă.</span>}
          {teams.map((id) => (
            <span
              key={id}
              className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${joinedTeams.has(id) ? "border-[var(--color-done)] text-[var(--color-done)]" : "border-line text-muted"}`}
            >
              {teamName(id)} {joinedTeams.has(id) ? "· în apel" : ""}
            </span>
          ))}
        </div>
      </section>

      {call.notice && (
        <p role="status" className="rounded-2xl border border-[var(--color-gold)] px-4 py-3 text-sm font-semibold">
          {call.notice}
        </p>
      )}

      <section aria-label="Participanți" className="rounded-3xl border border-line p-4">
        <h2 className="flex items-baseline justify-between text-sm font-bold">
          Participanți <span className="text-muted">{call.participants.length}</span>
        </h2>
        {call.participants.length === 0 && <p className="mt-2 text-sm text-muted">Nimeni în apel încă.</p>}
        <ul className="mt-3 space-y-2">
          {call.participants.map((person) => (
            <li
              key={person.id}
              className={`flex items-center justify-between gap-3 rounded-2xl border border-line px-3 py-2.5 ${call.speaking === person.id ? "call-speaking" : ""}`}
            >
              <span className="min-w-0">
                <span className="block truncate font-semibold">
                  {person.name} {person.self && <span className="text-muted">(tu)</span>}
                </span>
                <span className="block truncate text-xs text-muted">{person.label}</span>
              </span>
              <span className="shrink-0 text-right text-xs">
                <span className="block">{person.muted ? "🔇 mut" : call.speaking === person.id ? "🔊 vorbește" : "🎙️"}</span>
                <span className="block text-muted">{CONNECTION_LABEL[person.connection] ?? person.connection}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {call.error && (
        <p role="alert" className="rounded-2xl border border-[var(--color-critical)] px-4 py-3 text-sm">
          {call.error}
        </p>
      )}

      {call.micProblem && (
        <div role="alert" className="rounded-2xl border border-[var(--color-critical)] p-4 leading-relaxed">
          <p className="font-bold">{call.micProblem.title}</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm">
            {call.micProblem.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>
      )}
      {call.status === "requesting_mic" && <p role="status" className="font-semibold">Alege „Permite” în fereastra deschisă de browser.</p>}

      {!callSupported() ? (
        <p className="text-sm text-muted">Apelurile au nevoie de Supabase și de un browser cu WebRTC.</p>
      ) : !allowed ? (
        <p className="rounded-2xl border border-line px-4 py-3 text-sm text-muted">
          Nu ai acces la acest apel: intră doar echipele trimise la incident, managerii și directorul operațional.
        </p>
      ) : inCall ? (
        <div className="grid grid-cols-2 gap-3">
          {call.listening ? (
            <button
              type="button"
              onClick={() => void call.leave().then(() => call.join())}
              className="min-h-16 rounded-2xl border border-line bg-raised px-2 font-bold"
            >
              Reintră cu microfon
            </button>
          ) : (
            <button
              type="button"
              onClick={call.toggleMute}
              aria-pressed={call.muted}
              className="min-h-16 rounded-2xl border border-line bg-raised text-lg font-bold"
            >
              {call.muted ? "Pornește microfonul" : "Mut"}
            </button>
          )}
          <button
            type="button"
            onClick={() => void call.leave()}
            className="min-h-16 rounded-2xl bg-[var(--color-critical)] text-lg font-extrabold text-night"
          >
            Ieși din apel
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => void call.join()}
          disabled={call.status === "requesting_mic"}
          className="min-h-16 w-full rounded-2xl bg-[var(--color-done)] text-lg font-extrabold uppercase tracking-wide text-night disabled:opacity-60"
        >
          {call.status === "requesting_mic"
            ? "Se cere microfonul…"
            : identity?.role === "director" || identity?.role === "manager"
              ? "Intră în apelul incidentului"
              : call.participants.length > 0
                ? "Intră în apel"
                : "Pornește apelul"}
        </button>
      )}
      {callSupported() && allowed && !inCall && (call.micProblem || call.error) && (
        <button type="button" onClick={() => void call.join({ listenOnly: true })} className="min-h-14 w-full rounded-2xl border border-line bg-raised font-bold">
          Intră fără microfon, doar asculți
        </button>
      )}

      <p className="text-xs leading-relaxed text-muted">
        Apelul nu se înregistrează. Ieșirea audio (difuzor sau cască) o alege telefonul; pe desktop, cea setată în sistem.
        Când intră un manager sau directorul, toți participanții văd un anunț.
      </p>
    </div>
  );
}
