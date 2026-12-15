"use client";

import { useState } from "react";
import { TeamMembers } from "@/components/ui/team-members";
import { useFieldSession } from "@/lib/field/session";
import { useIncidents } from "@/lib/incident-store";
import { DEPARTMENTS, TEAMS } from "@/lib/mock-data";
import { departmentName, zoneName } from "@/lib/labels";
import { GlassCard } from "../_components/ui/glass-card";
import { StatusIndicator } from "../_components/ui/status-indicator";

// Echipa și departamentul. Incidentele se alocă echipelor (TEAMS), nu persoanelor;
// membrii sunt fictivi (lib/team-members.ts) până există evidența personalului în baza de date.
export default function TeamPage() {
  const { team, session, title } = useFieldSession();
  const { incidents } = useIncidents();
  const [openId, setOpenId] = useState<string | null>(null);
  if (!session) return null;

  const workload = (teamId: string) => {
    const active = incidents.filter((incident) => incident.teamId === teamId && (incident.status === "aprobat" || incident.status === "in_lucru"));
    return { active: active.length, inProgress: active.some((incident) => incident.status === "in_lucru") };
  };
  const me = { name: session.name, lead: session.role === "team_lead" };
  const colleagues = TEAMS.filter((item) => item.departmentId === session.departmentId);
  const mine = team ? workload(team.id) : null;

  return (
    <main className="stagger space-y-4">
      <div>
        <p className="eyebrow">{departmentName(session.departmentId)}</p>
        <h1 className="mt-1 font-sign text-5xl font-extrabold leading-none text-holo">{team ? "Echipa" : "Echipele"}</h1>
      </div>

      {team && mine && (
        <GlassCard depth="panel" className="p-5">
          <p className="font-sign text-3xl font-extrabold">{team.name}</p>
          <p className="text-sm text-muted">
            Post la {zoneName(team.zoneId)} · {title}: {session.name}
          </p>
          <div className="mt-4">
            <StatusIndicator
              live
              color={mine.inProgress ? "var(--color-high)" : mine.active ? "var(--cyan)" : "var(--color-done)"}
              label={mine.inProgress ? "În intervenție" : mine.active ? `${mine.active} sarcină(i) de început` : "Disponibilă"}
              className="text-sm font-semibold"
            />
          </div>
          <h2 className="mt-5 mb-2 font-bold">Membrii echipei</h2>
          <TeamMembers teamId={team.id} me={me} className="text-sm" />
        </GlassCard>
      )}

      <section className="space-y-3">
        <h2 className="font-sign text-2xl font-bold">Echipele departamentului</h2>
        {colleagues.map((item) => {
          const load = workload(item.id);
          return (
            <GlassCard
              key={item.id}
              depth="card"
              glow={item.id === team?.id ? "var(--cyan)" : undefined}
              className="p-4"
            >
              <button
                type="button"
                onClick={() => setOpenId(item.id === openId ? null : item.id)}
                aria-expanded={item.id === openId}
                className="flex w-full items-center justify-between gap-3 text-left"
              >
                <div>
                  <p className="font-semibold">
                    {item.name}
                    {item.id === team?.id && <span className="ml-2 text-xs text-[var(--cyan)]">tu</span>}
                  </p>
                  <p className="text-xs text-muted">{zoneName(item.zoneId)}</p>
                </div>
                <StatusIndicator
                  color={load.inProgress ? "var(--color-high)" : load.active ? "var(--cyan)" : "var(--color-done)"}
                  label={load.inProgress ? "Ocupată" : load.active ? "Are sarcini" : "Liberă"}
                  className="text-xs font-semibold"
                />
              </button>
              {item.id === openId && <TeamMembers teamId={item.id} me={item.id === team?.id ? me : undefined} className="mt-3 border-t border-line pt-3 text-sm" />}
            </GlassCard>
          );
        })}
      </section>

      <GlassCard className="p-4 text-xs leading-relaxed text-muted">
        Celelalte departamente:{" "}
        {DEPARTMENTS.filter((item) => item.id !== session.departmentId)
          .map((item) => item.name)
          .join(", ")}.
      </GlassCard>
    </main>
  );
}
