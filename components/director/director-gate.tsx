"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { directorCode } from "@/lib/director";
import { useIncidents } from "@/lib/incident-store";

/** Copiii apar doar după codul de director, cerut o dată pe dispozitiv și verificat în baza de date. */
export function DirectorGate({ children }: { children: ReactNode }) {
  const { live, unlockDirector } = useIncidents();
  const saved = directorCode.useValue();
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  if (!live || saved) return children;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!code.trim() || pending) return;
    setPending(true);
    const result = await unlockDirector(code.trim());
    setPending(false);
    setProblem(result === "ok" ? null : result === "gresit" ? "Codul nu e corect." : "Nu am putut verifica. Verifică internetul și încearcă din nou.");
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <Input
        label="Codul directorului operațional"
        type="password"
        autoComplete="current-password"
        value={code}
        onChange={(event) => setCode(event.target.value)}
        aria-invalid={problem !== null}
      />
      {problem && (
        <p role="alert" className="text-sm text-high">
          {problem}
        </p>
      )}
      <Button type="submit" variant="secondary" loading={pending} disabled={!code.trim()}>
        Intră ca director
      </Button>
    </form>
  );
}
