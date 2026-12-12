import { DEPARTMENTS, TEAMS, ZONES } from "./mock-data";
import type { DepartmentId, IncidentStatus, Severity } from "./types";

export const STATUS_LABEL: Record<IncidentStatus, string> = {
  raportat: "Se analizează",
  analizat: "Așteaptă aprobare",
  aprobat: "Trimis echipei",
  in_lucru: "În lucru",
  rezolvat: "Rezolvat",
};

export const HISTORY_LABEL: Record<IncidentStatus, string> = {
  raportat: "Raportat",
  analizat: "Analizat",
  aprobat: "Aprobat și trimis echipei",
  in_lucru: "Intervenție începută",
  rezolvat: "Rezolvat",
};

export const SEVERITY_LABEL: Record<Severity, string> = {
  critica: "Critică",
  ridicata: "Ridicată",
  medie: "Medie",
  scazuta: "Scăzută",
};

export const SEVERITY_COLOR: Record<Severity, string> = {
  critica: "var(--color-critical)",
  ridicata: "var(--color-high)",
  medie: "var(--color-medium)",
  scazuta: "var(--color-low)",
};

export function zoneName(id: string) {
  return ZONES.find((zone) => zone.id === id)?.name ?? id;
}

export function teamName(id: string | null) {
  return TEAMS.find((team) => team.id === id)?.name ?? "Nealocată";
}

export function departmentName(id: DepartmentId) {
  return DEPARTMENTS.find((department) => department.id === id)?.name ?? id;
}

export function formatTime(iso: string) {
  return new Intl.DateTimeFormat("ro-RO", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Bucharest",
  }).format(new Date(iso));
}
