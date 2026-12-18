import { z } from "zod";

// Fără eval: CSP-ul site-ului îl blochează, iar zod ar încerca să-l folosească la prima validare.
z.config({ jitless: true });

// Contractul răspunsului AI (AIIncidentAnalysis). E folosit:
// - pe server, ca format de structured output trimis modelului și pentru validare;
// - pe client, ca să citească în siguranță analiza salvată în incidents.triage.ai.
// Câmpuri adăugate față de specificație: type_label, department_id, recommended_actions
// (sunt necesare ca să completăm coloana triage existentă, pe care o citește centrul de comandă).

export const MODES = ["INITIAL_TRIAGE", "MANAGER_OVERRIDE", "WAVE_ESCALATION_OR_REROUTE"] as const;
export const AI_SEVERITIES = ["LOW", "MEDIUM", "HIGH", "CRITICAL"] as const;
export const ALERT_MODES = ["NORMAL", "HIGH_NOISE_STAGE", "DISCREET_VIBE"] as const;
export const ALERT_INTENSITIES = [...ALERT_MODES, "MAX_EMERGENCY_OVERRIDE"] as const;
export const AI_DEPARTMENTS = ["securitate", "medical", "tehnic", "logistica", "curatenie"] as const;

const PingTarget = z.object({
  id: z.string(),
  name: z.string(),
  role: z.string(),
  distance_meters: z.number(),
  landmark_nearby: z.string(),
  alert_intensity: z.enum(ALERT_INTENSITIES),
});

export const AIIncidentAnalysisSchema = z.object({
  mode_used: z.enum(MODES),
  ping_wave: z.number(),
  current_radius_meters: z.number(),
  should_expand_wave: z.boolean(),
  next_wave_radius_meters: z.number().nullable(),
  severity: z.enum(AI_SEVERITIES),
  type_label: z.string(),
  department_id: z.enum(AI_DEPARTMENTS),
  is_clustered: z.boolean(),
  cluster_count: z.number(),
  cluster_note: z.string().nullable(),
  zone_protection_note: z.string().nullable(),
  solution_summary: z.string(),
  recommended_actions: z.array(z.string()),
  primary_staff: z
    .object({
      id: z.string(),
      name: z.string(),
      role: z.string(),
      current_zone: z.string(),
      landmark_nearby: z.string(),
      distance_meters: z.number(),
      estimated_arrival_seconds: z.number().nullable(),
      alert_intensity: z.enum(ALERT_INTENSITIES),
    })
    .nullable(),
  ping_staff_ids: z.array(z.string()),
  ping_targets: z.array(PingTarget),
  ping_message: z.string(),
  quick_checks: z.object({
    zone_context: z.string(),
    severity_reason: z.string(),
    available_staff_note: z.string(),
  }),
  audit_summary: z.string(),
  reasoning: z.string(),
});

export type AIIncidentAnalysis = z.infer<typeof AIIncidentAnalysisSchema>;
export type AIMode = (typeof MODES)[number];
export type AISeverity = (typeof AI_SEVERITIES)[number];
export type AlertMode = (typeof ALERT_MODES)[number];
