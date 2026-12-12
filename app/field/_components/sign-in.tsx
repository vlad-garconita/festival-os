"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { MANAGER_TITLE, ROLE_LABEL, type Role } from "@/lib/hierarchy";
import { useFieldSession } from "@/lib/field/session";
import { zoneName } from "@/lib/labels";
import { DEPARTMENTS, FESTIVAL, TEAMS } from "@/lib/mock-data";
import type { DepartmentId } from "@/lib/types";
import { GlassCard } from "./ui/glass-card";
import { FuturisticInput, FuturisticSelect } from "./ui/fields";
import { MagneticButton } from "./ui/magnetic-button";

const ROLES: Role[] = ["staff", "team_lead", "manager", "director"];

const ROLE_HINT: Record<Role, string> = {
  staff: "Raportezi incidente și vezi sarcinile echipei tale.",
  team_lead: "Accepți sau refuzi sarcinile echipei, le pornești și le închizi.",
  manager: "Aprobi intervențiile departamentului tău și trimiți echipele lui.",
  director: "Vezi tot festivalul și primești ce e critic sau întârziat.",
};

export function SignIn() {
  const { signIn } = useFieldSession();
  const [name, setName] = useState("");
  const [role, setRole] = useState<Role>("staff");
  const [departmentId, setDepartmentId] = useState<DepartmentId>(DEPARTMENTS[0].id);
  const [teamId, setTeamId] = useState(TEAMS[0].id);

  const departmentTeams = TEAMS.filter((team) => team.departmentId === departmentId);

  function chooseDepartment(next: DepartmentId) {
    setDepartmentId(next);
    setTeamId(TEAMS.find((team) => team.departmentId === next)?.id ?? "");
  }

  function chooseTeam(next: string) {
    setTeamId(next);
    const team = TEAMS.find((item) => item.id === next);
    if (team) setDepartmentId(team.departmentId);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim() || role === "director") return;
    signIn({ name: name.trim(), role, departmentId, teamId: role === "manager" ? null : teamId });
  }

  return (
    <main className="page-enter mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 py-10">
      <div className="relative mb-8 grid size-20 place-items-center rounded-[26px] glass-panel neon-ring">
        <span className="font-sign text-3xl font-extrabold text-holo">OS</span>
      </div>
      <p className="eyebrow">{FESTIVAL.name} · {FESTIVAL.day}</p>
      <h1 className="mt-3 font-sign text-6xl font-extrabold leading-[0.9]">
        <span className="text-holo">FESTIVAL OS</span>
        <span className="mt-1 block text-3xl font-bold text-muted">Field Operations</span>
      </h1>
      <p className="mt-4 leading-relaxed text-muted">Intră în tură ca să vezi ce ai de făcut și să raportezi incidente în câteva secunde.</p>

      <GlassCard depth="panel" className="mt-8 p-5">
        <form onSubmit={submit} className="space-y-5">
          <fieldset>
            <legend className="text-sm font-semibold">Rolul tău</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {ROLES.map((value) => (
                <button key={value} type="button" className="chip justify-center! px-2! py-2 text-center leading-tight" aria-pressed={role === value} onClick={() => setRole(value)}>
                  {ROLE_LABEL[value]}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted">{ROLE_HINT[role]}</p>
          </fieldset>

          {role === "director" ? (
            <Link href="/command-center" className="mbtn mbtn--primary w-full">
              Deschide Centrul de comandă
            </Link>
          ) : (
            <>
              <FuturisticInput label="Numele tău" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" maxLength={30} placeholder="ex. Andrei Popescu" enterKeyHint="go" />

              {role !== "staff" && (
                <FuturisticSelect
                  label="Departamentul tău"
                  hint={role === "manager" ? `Funcția ta: ${MANAGER_TITLE[departmentId]}` : undefined}
                  value={departmentId}
                  onChange={(event) => chooseDepartment(event.target.value as DepartmentId)}
                >
                  {DEPARTMENTS.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
                </FuturisticSelect>
              )}

              {role === "team_lead" && (
                <FuturisticSelect label="Echipa pe care o conduci" value={teamId} onChange={(event) => chooseTeam(event.target.value)}>
                  {departmentTeams.map((team) => (
                    <option key={team.id} value={team.id}>
                      {team.name} · {zoneName(team.zoneId)}
                    </option>
                  ))}
                </FuturisticSelect>
              )}

              {role === "staff" && (
                <FuturisticSelect label="Echipa ta" value={teamId} onChange={(event) => chooseTeam(event.target.value)}>
                  {DEPARTMENTS.map((department) => (
                    <optgroup key={department.id} label={department.name}>
                      {TEAMS.filter((team) => team.departmentId === department.id).map((team) => (
                        <option key={team.id} value={team.id}>
                          {team.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </FuturisticSelect>
              )}

              <MagneticButton type="submit" variant="primary" size="lg" block disabled={!name.trim()}>
                Intră în tură
              </MagneticButton>
            </>
          )}
        </form>
      </GlassCard>

      <p className="mt-5 text-xs leading-relaxed text-muted">
        Mod demo, fără parolă. Într-un festival real, rolul vine din contul angajatului, creat de organizator.
      </p>
    </main>
  );
}
