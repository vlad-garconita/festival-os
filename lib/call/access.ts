import { dispatchedTeamIds } from "@/lib/dispatch/plan";
import type { Incident } from "@/lib/types";
import type { CallRole } from "./use-incident-call";

// Cine poate intra în apelul unui incident.
// - Directorul operațional și managerii: în ORICE apel activ, oricând, fără invitație.
//   (În ierarhia demo, managerul de departament ține și rolul de manager operațional.)
// - Echipele: doar dacă au fost trimise la incident (atribuite, notificate sau au preluat sprijinul).
//
// LIMITĂ: aplicația nu are încă autentificare reală (rolul se alege la intrare), deci regula e
// verificată în interfață, nu pe server. Pentru producție: Supabase Auth + canale Realtime private
// cu politici RLS pe realtime.messages (vezi docs/EMERGENCY_DISPATCH.md).

interface AccessEvent {
  incident_id: string;
  kind: string;
  team_id: string | null;
  payload: Record<string, unknown>;
}

export type RoomState = "CREATED" | "WAITING_FOR_PARTICIPANTS" | "ACTIVE" | "ENDED";

export function canJoinCall(role: CallRole, teamId: string | null, incident: Incident, events: AccessEvent[]) {
  if (incident.status === "rezolvat") return false;
  if (role === "director" || role === "manager") return true;
  return teamId !== null && dispatchedTeamIds(events, incident).includes(teamId);
}

export function callRoomExists(events: AccessEvent[], incidentId: string) {
  return events.some((event) => event.incident_id === incidentId && event.payload.decision === "CALL_ROOM_CREATED");
}

// O cameră există automat când la incident sunt trimise mai multe echipe; pentru o singură echipă
// se poate deschide oricând (prima persoană care intră o „creează”).
export function roomState(incident: Incident, events: AccessEvent[], participants: number): RoomState {
  if (incident.status === "rezolvat") return "ENDED";
  if (participants >= 2) return "ACTIVE";
  if (participants === 1) return "WAITING_FOR_PARTICIPANTS";
  return callRoomExists(events, incident.id) ? "CREATED" : "WAITING_FOR_PARTICIPANTS";
}

export const ROOM_LABEL: Record<RoomState, string> = {
  CREATED: "Cameră creată",
  WAITING_FOR_PARTICIPANTS: "Așteaptă participanți",
  ACTIVE: "Apel activ",
  ENDED: "Încheiat",
};
