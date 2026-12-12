"use client";

import Link from "next/link";
import { callRoomExists } from "@/lib/call/access";
import { autoDispatchEvent, dispatchedTeamIds, dispatchStage, STAGE_LABEL } from "@/lib/dispatch/plan";
import { useOpsEvents } from "@/lib/field/events";
import { formatTime, teamName } from "@/lib/labels";
import type { Incident } from "@/lib/types";

// Panou pentru Centrul de comandă: starea dispeceratului automat + „Intră în apel” pentru director.
// Se folosește în detaliile incidentului; nu schimbă restul paginii.
export function IncidentCallPanel({ incident, href = `/command-center/call/${incident.id}` }: { incident: Incident; href?: string }) {
  const { events } = useOpsEvents();
  if (incident.status !== "aprobat" && incident.status !== "in_lucru") return null;
  const auto = autoDispatchEvent(events, incident.id);
  const teams = dispatchedTeamIds(events, incident);
  const room = callRoomExists(events, incident.id);

  return (
    <section aria-label="Dispecerat și apel" className="space-y-3 rounded-[var(--radius-card,16px)] border border-line p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">{STAGE_LABEL[dispatchStage(incident, events)]}</p>
        {auto && <p className="text-xs text-muted">Dispecerat automat la {formatTime(auto.created_at)}, fără aprobare</p>}
      </div>
      <p className="text-muted">Echipe trimise: {teams.length ? teams.map((id) => teamName(id)).join(", ") : "—"}</p>
      <Link
        href={href}
        className="flex min-h-11 items-center justify-center rounded-xl bg-[var(--color-done)] px-4 font-extrabold uppercase tracking-wide text-night"
      >
        {room ? "Intră în apelul activ" : "Deschide apelul incidentului"}
      </Link>
    </section>
  );
}
