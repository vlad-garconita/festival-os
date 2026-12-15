import { dispatchedTeamIds } from "./dispatch/plan";
import type { OpsEvent } from "./field/events";
import { createLocalValue } from "./field/local-value";
import { ROLE_LABEL } from "./hierarchy";
import type { Incident, IncidentStatus, Triage } from "./types";

// Ce poate face directorul operațional cu orice incident, oricând. Regulile sunt verificate și în baza de date
// (supabase/migrations/20261215170000_director_control.sql), unde fiecare cerere are nevoie de codul directorului.

export const DIRECTOR = ROLE_LABEL.director;

/** Codul introdus pe dispozitivul ăsta; null = neintrodus. */
export const directorCode = createLocalValue<string | null>("festival-os.director.code", (raw) => {
  try {
    const value: unknown = JSON.parse(raw ?? "null");
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
});

/** Starea completă pe care o alege directorul. */
export interface DirectorDraft {
  description: string;
  zoneId: string;
  triage: Triage | null;
  status: IncidentStatus;
  teamId: string | null;
}

const HAS_TEAM: readonly IncidentStatus[] = ["aprobat", "in_lucru"];

/** De ce nu se poate salva, sau null. */
export function draftProblem({ description, triage, status, teamId }: DirectorDraft): string | null {
  if (description.trim().length < 3) return "Descrierea e prea scurtă.";
  if (triage && !triage.type.trim()) return "Scrie tipul incidentului.";
  if (!triage && status !== "raportat" && status !== "rezolvat") return "Incidentul are nevoie întâi de o analiză.";
  if (HAS_TEAM.includes(status) && !teamId) return "Alege echipa care merge.";
  return null;
}

/** Înainte de aprobare nu există echipă; la „Rezolvat” rămâne cea care a fost. */
export function cleanDraft(draft: DirectorDraft): DirectorDraft {
  return {
    ...draft,
    description: draft.description.trim(),
    teamId: draft.status === "raportat" || draft.status === "analizat" ? null : draft.teamId,
  };
}

/** Aceeași regulă ca în baza de date, pentru modul local. */
export function applyDraft(incident: Incident, draft: DirectorDraft, at: string): Incident {
  const moved = incident.status !== draft.status || incident.teamId !== draft.teamId;
  return {
    ...incident,
    ...draft,
    position: incident.zoneId === draft.zoneId ? incident.position : null,
    history: moved ? [...incident.history, { at, status: draft.status, actor: DIRECTOR }] : incident.history,
  };
}

/** Cine trebuie chemat înapoi și cine trebuie trimis, după schimbarea făcută de director. */
export function teamChanges(before: Incident, after: Incident, events: OpsEvent[]) {
  const active = HAS_TEAM.includes(after.status);
  const restarted = active && !HAS_TEAM.includes(before.status);
  const withdrawn =
    after.status === "analizat" || after.status === "raportat"
      ? dispatchedTeamIds(events, before)
      : before.teamId && (before.teamId !== after.teamId || (restarted && before.status === "rezolvat"))
        ? [before.teamId]
        : [];
  return { recall: withdrawn, send: active && after.teamId && (restarted || before.teamId !== after.teamId) ? after.teamId : null };
}
