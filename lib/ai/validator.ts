import { AIIncidentAnalysisSchema, type AIIncidentAnalysis } from "./schema";
import { estimatedArrivalSeconds, leavesCriticalZoneUnderstaffed } from "./staff-matching";
import type { IncidentAIInput } from "./types";

// IncidentAIValidator: verifică răspunsul modelului ÎNAINTE să ajungă în aplicație.
// - schema (Zod);
// - fără personal inventat: orice id trebuie să fie printre candidații eligibili calculați de noi;
// - regulile ferme din specificație (MAX_EMERGENCY_OVERRIDE la CRITICAL, max 20 de cuvinte,
//   valul următor când nu mai e nimeni, clusterul din date reale).
// Ce se poate corecta determinist se corectează și se raportează în `corrections`.
// Personalul inventat sau o schemă invalidă = răspuns respins.

export type ValidationResult = { ok: true; analysis: AIIncidentAnalysis; corrections: string[] } | { ok: false; reason: string };

const MAX_PING_WORDS = 20;

export function validateAnalysis(raw: unknown, input: IncidentAIInput): ValidationResult {
  const parsed = AIIncidentAnalysisSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, reason: `Răspuns AI în afara schemei: ${parsed.error.issues[0]?.message ?? "invalid"}` };

  const analysis = structuredClone(parsed.data);
  const corrections: string[] = [];
  const eligible = new Set(input.eligible_staff_ids);
  const staffById = new Map(input.nearby_staff.map((member) => [member.id, member]));

  const invented = [
    ...analysis.ping_staff_ids,
    ...analysis.ping_targets.map((target) => target.id),
    ...(analysis.primary_staff ? [analysis.primary_staff.id] : []),
  ].filter((id) => !staffById.has(id));
  if (invented.length > 0) return { ok: false, reason: `AI-ul a propus personal inexistent: ${invented.join(", ")}` };

  const notEligible = analysis.ping_staff_ids.filter((id) => !eligible.has(id));
  if (notEligible.length > 0) {
    analysis.ping_staff_ids = analysis.ping_staff_ids.filter((id) => eligible.has(id));
    corrections.push(`Eliminat din notificare (neeligibil în valul curent): ${notEligible.join(", ")}`);
  }
  analysis.ping_staff_ids = [...new Set(analysis.ping_staff_ids)];

  // ping_targets se reconstruiesc din datele noastre, ca distanța și reperul să fie cele reale.
  const intensityFor = (id: string) =>
    analysis.severity === "CRITICAL" ? "MAX_EMERGENCY_OVERRIDE" : (staffById.get(id)?.preferred_alert_mode ?? "NORMAL");
  analysis.ping_targets = analysis.ping_staff_ids.map((id) => {
    const member = staffById.get(id)!;
    return {
      id,
      name: member.name,
      role: member.role,
      distance_meters: member.distance_meters,
      landmark_nearby: member.landmark_nearby,
      alert_intensity: intensityFor(id),
    };
  });

  if (analysis.primary_staff && !analysis.ping_staff_ids.includes(analysis.primary_staff.id)) {
    corrections.push("Responsabilul principal nu era în lista de notificare; a fost înlocuit cu primul eligibil.");
    analysis.primary_staff = null;
  }
  const primaryId = analysis.primary_staff?.id ?? analysis.ping_staff_ids[0];
  if (primaryId) {
    const member = staffById.get(primaryId)!;
    analysis.primary_staff = {
      id: member.id,
      name: member.name,
      role: member.role,
      current_zone: member.current_zone,
      landmark_nearby: member.landmark_nearby,
      distance_meters: member.distance_meters,
      estimated_arrival_seconds: estimatedArrivalSeconds(member.distance_meters),
      alert_intensity: intensityFor(member.id),
    };
  } else {
    analysis.primary_staff = null;
  }

  // Niciun candidat nou: se cere valul următor.
  const radii = input.wave_radii_meters;
  if (analysis.ping_staff_ids.length === 0) {
    if (!analysis.should_expand_wave) corrections.push("Nimeni eligibil în valul curent: se recomandă extinderea razei.");
    analysis.should_expand_wave = true;
    analysis.next_wave_radius_meters = input.ping_wave < radii.length ? radii[input.ping_wave] : null;
  } else if (analysis.should_expand_wave && analysis.next_wave_radius_meters === null && input.ping_wave < radii.length) {
    analysis.next_wave_radius_meters = radii[input.ping_wave];
  }
  analysis.ping_wave = input.ping_wave;
  analysis.current_radius_meters = input.max_radius_meters;
  analysis.mode_used = input.mode;

  // Clusterul vine din înregistrări reale, nu din estimarea modelului.
  const realCount = input.computed_cluster.count;
  const realClustered = realCount > 1 || input.incident.reports_count_last_10m > 1;
  if (analysis.cluster_count !== realCount || analysis.is_clustered !== realClustered) {
    corrections.push(`Cluster aliniat la datele reale: ${realCount} raport(e) în aceeași zonă în ultimele 15 minute.`);
  }
  analysis.cluster_count = realCount;
  analysis.is_clustered = realClustered;
  if (!realClustered) analysis.cluster_note = null;

  // Protecția zonelor critice: dacă AI-ul nu a semnalat riscul, îl adăugăm noi.
  const risky = analysis.ping_staff_ids
    .map((id) => staffById.get(id)!)
    .filter((member) => leavesCriticalZoneUnderstaffed(member, input.zone_staffing_counts));
  if (risky.length > 0 && !analysis.zone_protection_note) {
    analysis.zone_protection_note = `Atenție: ${risky.map((member) => `${member.name} (${member.landmark_nearby})`).join(", ")} ar lăsa o zonă critică sub minimul de personal.`;
    corrections.push("Adăugată nota de protecție a zonei critice.");
  }

  const words = analysis.ping_message.trim().split(/\s+/).filter(Boolean);
  if (words.length > MAX_PING_WORDS) {
    analysis.ping_message = words.slice(0, MAX_PING_WORDS).join(" ");
    corrections.push(`Mesajul de notificare a fost scurtat la ${MAX_PING_WORDS} de cuvinte.`);
  }

  if (input.mode === "MANAGER_OVERRIDE" && input.manager_custom_solution && !/manager/i.test(analysis.audit_summary)) {
    analysis.audit_summary = `OVERRIDE MANAGER: ${analysis.audit_summary}`;
    corrections.push("Marcat explicit override-ul managerului în audit_summary.");
  }

  analysis.recommended_actions = analysis.recommended_actions.filter((item) => item.trim()).slice(0, 10);
  return { ok: true, analysis, corrections };
}
