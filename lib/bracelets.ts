import type { DepartmentId } from "./types";

// Brățările vizitatorilor. PERSOANE ȘI DATE FICTIVE: nu avem acces la brățările reale ale festivalului.
// Pentru un festival real, `findBracelet` ar cere fișa de la sistemul de bilete, cu verificarea rolului pe server.

export type ScanReason = "medical" | "securitate";

export interface Bracelet {
  code: string;
  name: string;
  age: number;
  ticket: string;
  status: "valida" | "blocata";
  access: string;
  securityNote: string | null;
  guardian: string | null;
  medical: { allergies: string; conditions: string; medication: string; contact: string };
}

const NONE = "Nimic declarat";

export const BRACELETS: Bracelet[] = [
  {
    code: "NV-1042",
    name: "Mara Ionescu",
    age: 22,
    ticket: "Abonament 4 zile",
    status: "valida",
    access: "Zona generală și camping",
    securityNote: null,
    guardian: null,
    medical: { allergies: "Penicilină", conditions: "Diabet de tip 1", medication: "Insulină", contact: "Andrei, frate" },
  },
  {
    code: "NV-2087",
    name: "Tudor Marin",
    age: 16,
    ticket: "Bilet de o zi",
    status: "valida",
    access: "Zona generală",
    securityNote: "Minor. Nu are acces la băuturi alcoolice.",
    guardian: "Elena, mamă, în festival",
    medical: { allergies: NONE, conditions: "Astm", medication: "Inhalator", contact: "Elena, mamă, în festival" },
  },
  {
    code: "NV-3310",
    name: "Irina Dobre",
    age: 31,
    ticket: "VIP 4 zile",
    status: "valida",
    access: "Zona generală și VIP",
    securityNote: null,
    guardian: null,
    medical: { allergies: NONE, conditions: NONE, medication: NONE, contact: "Paul, soț" },
  },
  {
    code: "NV-4475",
    name: "Radu Stan",
    age: 28,
    ticket: "Abonament 4 zile",
    status: "blocata",
    access: "Fără acces",
    securityNote: "Brățară declarată pierdută. Verifică identitatea persoanei.",
    guardian: null,
    medical: { allergies: "Nuci", conditions: NONE, medication: NONE, contact: "Ioana, soră" },
  },
];

// Departamentul hotărăște ce date se văd: paza nu vede date medicale, medicul nu vede observațiile pazei.
export function scanReasonFor(departmentId: DepartmentId | undefined): ScanReason | null {
  return departmentId === "medical" || departmentId === "securitate" ? departmentId : null;
}

export function findBracelet(code: string | undefined) {
  return BRACELETS.find((item) => item.code === code) ?? null;
}

export const BRACELET_SCAN = "BRACELET_SCAN";

// Jurnalul poate fi citit de oricine are aplicația, deci aici ajunge doar codul, fără nume și fără date medicale.
export function braceletScanEvent(incidentId: string, code: string, reason: ScanReason, teamId: string | null, actor: string) {
  return {
    id: `scan-${incidentId}-${code}-${reason}`,
    incident_id: incidentId,
    kind: "message" as const,
    team_id: teamId,
    actor,
    payload: { kind: BRACELET_SCAN, code, reason, text: `Brățara ${code} a fost scanată. Motiv: ${reason === "medical" ? "medical" : "de securitate"}.` },
  };
}

export function braceletScans(events: { incident_id: string; payload: Record<string, unknown>; created_at: string }[], incidentId: string) {
  return events
    .filter((event) => event.incident_id === incidentId && event.payload.kind === BRACELET_SCAN)
    .map((event) => ({ code: String(event.payload.code), reason: event.payload.reason as ScanReason, at: event.created_at }));
}
