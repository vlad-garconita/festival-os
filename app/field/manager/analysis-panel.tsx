"use client";

import type { AIIncidentAnalysis } from "@/lib/ai/schema";
import { SEVERITY_FROM_AI } from "@/lib/ai/triage";
import { SEVERITY_COLOR, SEVERITY_LABEL, departmentName, teamName } from "@/lib/labels";
import { AnimatedBadge } from "../_components/ui/status-indicator";

const INTENSITY_LABEL: Record<string, string> = {
  NORMAL: "Normal",
  HIGH_NOISE_STAGE: "Zgomot mare · scenă",
  DISCREET_VIBE: "Vibrație discretă",
  MAX_EMERGENCY_OVERRIDE: "URGENȚĂ MAXIMĂ",
};

const MODE_LABEL: Record<AIIncidentAnalysis["mode_used"], string> = {
  INITIAL_TRIAGE: "Triaj inițial",
  MANAGER_OVERRIDE: "Override manager",
  WAVE_ESCALATION_OR_REROUTE: "Escaladare / redirecționare",
};

function Check({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-2xl border border-white/5 bg-black/25 p-3">
      <p className="eyebrow text-[12px]!">{title}</p>
      <p className="mt-1 text-sm leading-relaxed">{text}</p>
    </div>
  );
}

export function AnalysisPanel({ analysis, model, corrections }: { analysis: AIIncidentAnalysis; model?: string; corrections?: string[] }) {
  const severity = SEVERITY_FROM_AI[analysis.severity];
  const color = SEVERITY_COLOR[severity];

  return (
    <div className="ai-panel">
      <div className="space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="eyebrow text-[12px]! text-[#c3a8ff]!">
            AI · {MODE_LABEL[analysis.mode_used]} · val {analysis.ping_wave} ({analysis.current_radius_meters} m)
          </p>
          <AnimatedBadge color={color}>{SEVERITY_LABEL[severity]} · recomandat</AnimatedBadge>
        </div>

        <div>
          <p className="font-sign text-2xl font-bold leading-tight">{analysis.type_label}</p>
          <p className="text-xs text-muted">Departament propus: {departmentName(analysis.department_id)}</p>
        </div>

        {analysis.is_clustered && (
          <p className="rounded-2xl border border-[rgb(255_176_74/0.4)] bg-[rgb(255_176_74/0.1)] px-3 py-2 text-sm">
            <strong>Cluster · {analysis.cluster_count} rapoarte.</strong> {analysis.cluster_note}
          </p>
        )}
        {analysis.zone_protection_note && (
          <p className="rounded-2xl border border-critical/40 bg-critical/10 px-3 py-2 text-sm">
            <strong>Protecție zonă:</strong> {analysis.zone_protection_note}
          </p>
        )}

        <div>
          <p className="eyebrow text-[12px]!">Soluție propusă</p>
          <p className="mt-1 leading-relaxed">{analysis.solution_summary}</p>
          {analysis.recommended_actions.length > 0 && (
            <ul className="mt-2 space-y-1 text-sm">
              {analysis.recommended_actions.map((action) => (
                <li key={action} className="flex gap-2">
                  <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--cyan)] shadow-[0_0_8px_var(--cyan)]" />
                  {action}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="grid gap-2">
          <Check title="Context zonă" text={analysis.quick_checks.zone_context} />
          <Check title="De ce această severitate" text={analysis.quick_checks.severity_reason} />
          <Check title="Personal disponibil" text={analysis.quick_checks.available_staff_note} />
        </div>

        <div>
          <p className="eyebrow text-[12px]!">De notificat</p>
          {analysis.ping_targets.length === 0 ? (
            <p className="mt-1 text-sm text-high">
              Nicio echipă eligibilă în raza curentă.
              {analysis.next_wave_radius_meters ? ` Următorul val: ${analysis.next_wave_radius_meters} m.` : " Nu mai există un val mai mare configurat."}
            </p>
          ) : (
            <ul className="mt-2 space-y-2">
              {analysis.ping_targets.map((target) => (
                <li key={target.id} className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.03] px-3 py-2 text-sm">
                  <span>
                    <span className="font-semibold">{teamName(target.id)}</span>
                    {analysis.primary_staff?.id === target.id && <span className="ml-2 text-xs text-[var(--cyan)]">principal</span>}
                    <span className="block text-xs text-muted">
                      {target.landmark_nearby} · {target.distance_meters === 0 ? "în zonă" : `${target.distance_meters} m`}
                      {analysis.primary_staff?.id === target.id && analysis.primary_staff.estimated_arrival_seconds !== null
                        ? ` · ~${Math.max(1, Math.round(analysis.primary_staff.estimated_arrival_seconds / 60))} min`
                        : ""}
                    </span>
                  </span>
                  <span className={`text-[12px] font-bold uppercase ${target.alert_intensity === "MAX_EMERGENCY_OVERRIDE" ? "text-critical" : "text-muted"}`}>
                    {INTENSITY_LABEL[target.alert_intensity] ?? target.alert_intensity}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {analysis.ping_message && (
            <p className="mt-2 rounded-xl border border-[rgb(57_230_255/0.3)] bg-[rgb(57_230_255/0.06)] px-3 py-2 font-mono text-xs">„{analysis.ping_message}”</p>
          )}
        </div>

        <details className="text-xs text-muted">
          <summary className="cursor-pointer font-semibold">Audit și raționament</summary>
          <p className="mt-2 leading-relaxed">{analysis.audit_summary}</p>
          <p className="mt-2 leading-relaxed">{analysis.reasoning}</p>
          {corrections && corrections.length > 0 && (
            <ul className="mt-2 list-disc space-y-1 pl-4">
              {corrections.map((item) => (
                <li key={item}>Validator: {item}</li>
              ))}
            </ul>
          )}
          {model && <p className="mt-2">Model: {model}</p>}
        </details>
      </div>
    </div>
  );
}
