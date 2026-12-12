"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/select-field";
import { FESTIVAL, TEAMS } from "@/lib/mock-data";
import { useFieldSession } from "@/lib/field/session";

export function SignIn() {
  const { signIn } = useFieldSession();
  const [name, setName] = useState("");
  const [teamId, setTeamId] = useState(TEAMS[0].id);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    signIn({ name: name.trim(), teamId });
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-6 py-10">
      <p className="text-sm font-semibold uppercase tracking-widest text-muted">{FESTIVAL.name}</p>
      <h1 className="mt-2 font-sign text-5xl font-extrabold leading-none">
        FESTIVAL OS
        <span className="block text-3xl font-bold text-muted">Teren</span>
      </h1>
      <p className="mt-4 leading-relaxed text-muted">
        Intră în tură ca să vezi sarcinile echipei tale și să raportezi incidente.
      </p>

      <form onSubmit={submit} className="mt-8 space-y-5">
        <label className="block text-sm">
          <span className="text-muted">Numele tău</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="name"
            required
            className="mt-1 w-full rounded border border-line bg-raised px-3 py-3 text-base text-ink"
            placeholder="ex. Andrei Popescu"
          />
        </label>
        <SelectField label="Echipa ta" value={teamId} onChange={setTeamId}>
          {TEAMS.map((team) => (
            <option key={team.id} value={team.id}>
              {team.name}
            </option>
          ))}
        </SelectField>
        <Button type="submit" variant="action" disabled={!name.trim()}>
          Intră în tură
        </Button>
      </form>

      <p className="mt-6 rounded border border-line bg-surface/60 px-4 py-3 text-xs leading-relaxed text-muted">
        Mod demo: nu există încă autentificare reală. În versiunea cu backend, angajatul intră cu un cod de
        acces primit de la organizator, validat pe server.
      </p>
    </main>
  );
}
