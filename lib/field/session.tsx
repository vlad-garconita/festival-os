"use client";

import { createContext, useContext, type ReactNode } from "react";
import { roleTitle, type Role } from "@/lib/hierarchy";
import { DEPARTMENTS, TEAMS } from "@/lib/mock-data";
import type { DepartmentId, Team } from "@/lib/types";
import { createLocalValue } from "./local-value";

// Sesiune DEMO: angajatul își alege numele și rolul. Nu e autentificare reală.
// Directorul operațional lucrează din Centrul de comandă, deci nu are sesiune pe telefon.
export type FieldRole = Exclude<Role, "director">;

export interface FieldSession {
  name: string;
  role: FieldRole;
  departmentId: DepartmentId;
  // null pentru managerul de departament, care nu face parte dintr-o echipă.
  teamId: string | null;
}

interface FieldSessionStore {
  ready: boolean;
  session: FieldSession | null;
  team: Team | null;
  title: string;
  // Cum apare persoana în rapoarte și în istoric: „Ana (Manager Securitate)”.
  signature: string;
  isManager: boolean;
  canRunTasks: boolean;
  signIn: (session: FieldSession) => void;
  signOut: () => void;
}

const FieldSessionContext = createContext<FieldSessionStore | null>(null);

const ROLES: FieldRole[] = ["manager", "team_lead", "staff"];

const sessionValue = createLocalValue<FieldSession | null>("festival-os.field.session", (raw) => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<FieldSession>;
    const team = TEAMS.find((item) => item.id === parsed.teamId);
    const role = ROLES.find((item) => item === parsed.role) ?? "staff";
    const departmentId = team?.departmentId ?? DEPARTMENTS.find((item) => item.id === parsed.departmentId)?.id;
    if (!parsed.name || !departmentId || (role !== "manager" && !team)) return null;
    return { name: parsed.name, role, departmentId, teamId: role === "manager" ? null : (team?.id ?? null) };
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
  const title = session ? roleTitle(session.role, session.departmentId) : "";
  const signature = session ? `${session.name} (${team && session.role === "staff" ? team.name : team ? `${title}, ${team.name}` : title})` : "Personal";

  return (
    <FieldSessionContext.Provider
      value={{
        ready,
        session,
        team,
        title,
        signature,
        isManager: session?.role === "manager",
        canRunTasks: session?.role === "team_lead",
        signIn,
        signOut,
      }}
    >
      {children}
    </FieldSessionContext.Provider>
  );
}

export function useFieldSession() {
  const store = useContext(FieldSessionContext);
  if (!store) throw new Error("useFieldSession trebuie folosit în interiorul FieldSessionProvider");
  return store;
}
