"use client";

import { useState, type FormEvent } from "react";
import { FESTIVAL, TEAMS } from "@/lib/mock-data";
import { useFieldSession, type FieldRole } from "@/lib/field/session";
import { GlassCard } from "./ui/glass-card";
import { FuturisticInput, FuturisticSelect } from "./ui/fields";
import { MagneticButton } from "./ui/magnetic-button";

export function SignIn() {
  const { signIn } = useFieldSession();
  const [name, setName] = useState("");
  const [teamId, setTeamId] = useState(TEAMS[0].id);
  const [role, setRole] = useState<FieldRole>("staff");

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    signIn({ name: name.trim(), teamId, role });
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
      <p className="mt-4 leading-relaxed text-muted">Intră în tură ca să vezi sarcinile echipei tale și să raportezi incidente în câteva secunde.</p>

      <GlassCard depth="panel" className="mt-8 p-5">
        <form onSubmit={submit} className="space-y-5">
          <FuturisticInput label="Numele tău" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" maxLength={50} placeholder="ex. Andrei Popescu" enterKeyHint="go" />
          <FuturisticSelect label="Echipa ta" value={teamId} onChange={(event) => setTeamId(event.target.value)}>
            {TEAMS.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </FuturisticSelect>
          <fieldset>
            <legend className="text-sm font-semibold">Rol</legend>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {(
                [
                  ["staff", "Personal de teren"],
                  ["manager", "Manager de departament"],
                ] as const
              ).map(([value, label]) => (
                <button key={value} type="button" className="chip justify-center! text-center" aria-pressed={role === value} onClick={() => setRole(value)}>
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
          <MagneticButton type="submit" variant="primary" size="lg" block disabled={!name.trim()}>
            Intră în tură
          </MagneticButton>
        </form>
      </GlassCard>

      <p className="mt-5 text-xs leading-relaxed text-muted">
        Mod demo: nu există încă autentificare reală. În versiunea cu backend, angajatul intră cu un cod de acces primit de la organizator, validat pe server.
      </p>
    </main>
  );
}
