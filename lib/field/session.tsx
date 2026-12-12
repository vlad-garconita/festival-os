"use client";

import { createContext, useContext, type ReactNode } from "react";
import { TEAMS } from "@/lib/mock-data";
import type { Team } from "@/lib/types";
import { createLocalValue } from "./local-value";

// Sesiune DEMO: angajatul își alege numele și echipa. Nu e autentificare reală.
// Când există backend (Supabase), aici vine login-ul cu cod de acces validat pe server.
export type FieldRole = "staff" | "manager";

export interface FieldSession {
  name: string;
  teamId: string;
  // staff = personal de teren; manager = manager de departament (vede analiza AI și aprobă).
  role?: FieldRole;
}

interface FieldSessionStore {
  ready: boolean;
  session: FieldSession | null;
  team: Team | null;
  isManager: boolean;
  signIn: (session: FieldSession) => void;
  signOut: () => void;
}

const FieldSessionContext = createContext<FieldSessionStore | null>(null);

const sessionValue = createLocalValue<FieldSession | null>("festival-os.field.session", (raw) => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as FieldSession;
    return TEAMS.some((team) => team.id === parsed.teamId) ? parsed : null;
  } catch {
    return null;
  }
});

export function FieldSessionProvider({ children }: { children: ReactNode }) {
  const stored = sessionValue.useValue();
  const ready = stored !== undefined;
  const session = stored ?? null;

  function signIn(next: FieldSession) {
    sessionValue.write(next);
  }

  function signOut() {
    sessionValue.write(null);
  }

  const team = session ? (TEAMS.find((item) => item.id === session.teamId) ?? null) : null;

  return (
    <FieldSessionContext.Provider value={{ ready, session, team, isManager: session?.role === "manager", signIn, signOut }}>
      {children}
    </FieldSessionContext.Provider>
  );
}

export function useFieldSession() {
  const store = useContext(FieldSessionContext);
  if (!store) throw new Error("useFieldSession trebuie folosit în interiorul FieldSessionProvider");
  return store;
}
