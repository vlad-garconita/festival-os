import type { Severity, Triage } from "@/lib/types";
import { AIIncidentAnalysisSchema, type AIIncidentAnalysis, type AISeverity } from "./schema";

// Legătura dintre analiza AI și coloana existentă incidents.triage (citită de centrul de comandă).
// Câmpurile cerute de constrângerea incidents_triage_shape rămân exact ca înainte;
// analiza completă stă în triage.ai (jsonb acceptă chei suplimentare).

export interface TriageWithAI extends Triage {
  ai?: AIIncidentAnalysis;
  override?: { by: string; at: string; instruction: string } | null;
}

export const SEVERITY_FROM_AI: Record<AISeverity, Severity> = {
  LOW: "scazuta",
  MEDIUM: "medie",
  HIGH: "ridicata",
  CRITICAL: "critica",
};

export const SEVERITY_TO_AI: Record<Severity, AISeverity> = {
  scazuta: "LOW",
  medie: "MEDIUM",
  ridicata: "HIGH",
  critica: "CRITICAL",
};

export function readAnalysis(triage: Triage | null | undefined): AIIncidentAnalysis | null {
  const raw = (triage as TriageWithAI | null | undefined)?.ai;
  if (!raw) return null;
  const parsed = AIIncidentAnalysisSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

export function readOverride(triage: Triage | null | undefined) {
  return (triage as TriageWithAI | null | undefined)?.override ?? null;
}

function clip(text: string, max: number) {
  const clean = text.trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

export function toTriage(analysis: AIIncidentAnalysis, override: TriageWithAI["override"] = null): TriageWithAI {
  const actions = analysis.recommended_actions.map((item) => clip(item, 200)).filter(Boolean).slice(0, 10);
  return {
    type: clip(analysis.type_label || "Incident", 80),
    severity: SEVERITY_FROM_AI[analysis.severity],
    departmentId: analysis.department_id,
    summary: clip(analysis.solution_summary, 600),
    actions: actions.length > 0 ? actions : [clip(analysis.solution_summary, 200)],
    source: "ai",
    ai: analysis,
    override,
  };
}
