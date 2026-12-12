import { SEVERITY_TO_AI } from "@/lib/ai/triage";
import { zoneName } from "@/lib/labels";
import type { Incident } from "@/lib/types";

// Alerta pentru o echipă trimisă de un om, când nu există un mesaj scris de AI.
// Fără înregistrarea asta telefonul echipei nu sună.
export function teamPing(incident: Incident, teamId: string, actor: string, role: "assigned" | "reinforcement") {
  const { triage } = incident;
  return {
    incident_id: incident.id,
    kind: "ping" as const,
    team_id: teamId,
    actor,
    payload: {
      role,
      wave: 1,
      message: `${triage?.type ?? "Incident"} · ${zoneName(incident.zoneId)}: ${triage?.summary ?? incident.description}`.slice(0, 900),
      alert_intensity: triage?.severity === "critica" ? "MAX_EMERGENCY_OVERRIDE" : "NORMAL",
      severity: triage ? SEVERITY_TO_AI[triage.severity] : "MEDIUM",
    },
  };
}
