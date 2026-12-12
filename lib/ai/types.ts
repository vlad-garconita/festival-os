import type { AIIncidentAnalysis, AIMode, AlertMode } from "./schema";
import type { Incident } from "@/lib/types";

// Rolurile din specificație. Echipele existente (lib/mock-data.ts TEAMS) se mapează pe ele după departament.
export type StaffRole = "security" | "medical" | "volunteer" | "logistics" | "technical";

// Un candidat pentru notificare. În schema actuală unitatea de personal e ECHIPA (tabela/lista TEAMS),
// nu angajatul individual. Câmpurile pe care sistemul nu le are încă sunt null, nu inventate.
export interface StaffCandidate {
  id: string;
  name: string;
  role: StaffRole;
  department_id: string;
  current_zone: string;
  landmark_nearby: string;
  status: "ACTIV" | "NU POT";
  status_reason: string | null;
  distance_meters: number;
  battery_percent: number | null;
  shift_ending_soon: boolean | null;
  signal_ok: boolean | null;
  preferred_alert_mode: AlertMode;
}

export interface ZoneStaffing {
  zone: string;
  zone_name: string;
  critical: boolean;
  min_required: number;
  active_staff: number;
}

export interface IncidentAIInput {
  festival_context: unknown;
  mode: AIMode;
  ping_wave: number;
  max_radius_meters: number;
  wave_radii_meters: number[];
  already_pinged_ids: string[];
  declined_or_unavailable_ids: string[];
  reinforcements_requested: boolean;
  field_update_context?: unknown;
  incident: {
    id: string;
    zone: string;
    landmark: string;
    type: string;
    description: string;
    timestamp: string;
    reports_count_last_10m: number;
  };
  recent_incidents: Array<{ id: string; zone: string; status: string; type: string | null; description: string; minutes_before: number }>;
  computed_cluster: { count: number; incident_ids: string[] };
  zone_staffing_counts: ZoneStaffing[];
  nearby_staff: StaffCandidate[];
  eligible_staff_ids: string[];
  previous_analysis: Pick<AIIncidentAnalysis, "severity" | "solution_summary" | "ping_staff_ids"> | null;
  manager_custom_solution: string | null;
  data_gaps: string[];
}

// Ce trimite clientul către /api/ai/incident.
export interface AIRequestBody {
  mode: AIMode;
  incident_id: string;
  ping_wave?: number;
  already_pinged_ids?: string[];
  declined_or_unavailable_ids?: string[];
  reinforcements_requested?: boolean;
  field_update_context?: string | null;
  manager_custom_solution?: string | null;
  // Doar când nu există Supabase pe server (mod demo local): incidentele din browser.
  incidents?: Incident[];
}

export type AIResponseBody =
  | { ok: true; analysis: AIIncidentAnalysis; provider: string; model: string; input: IncidentAIInput; corrections: string[] }
  | { ok: false; reason: string; detail?: string; input?: IncidentAIInput };
