export type DepartmentId = "securitate" | "medical" | "tehnic" | "logistica" | "curatenie";
export type Severity = "critica" | "ridicata" | "medie" | "scazuta";
export type IncidentStatus = "raportat" | "analizat" | "aprobat" | "in_lucru" | "rezolvat";
export type ZoneKind = "scena" | "intrare" | "zona";

export interface Department {
  id: DepartmentId;
  name: string;
}

export interface Team {
  id: string;
  name: string;
  departmentId: DepartmentId;
  zoneId: string;
}

export interface Zone {
  id: string;
  name: string;
  kind: ZoneKind;
  x: number;
  y: number;
  width: number;
  depth: number;
  height: number;
}

/** Punct pe hartă, în aceleași unități ca `ZONES`. */
export interface MapPosition {
  x: number;
  y: number;
}

export interface Triage {
  type: string;
  severity: Severity;
  departmentId: DepartmentId;
  summary: string;
  actions: string[];
  source: "ai" | "manual" | "demo";
}

export interface HistoryEntry {
  at: string;
  status: IncidentStatus;
  actor: string;
}

export interface Incident {
  id: string;
  description: string;
  zoneId: string;
  /** locul exact ales de raportor; lipsește dacă știm doar zona */
  position?: MapPosition | null;
  photoUrl: string | null;
  reportedBy: string;
  status: IncidentStatus;
  triage: Triage | null;
  teamId: string | null;
  history: HistoryEntry[];
}
