import { createClient } from "@supabase/supabase-js";
import { DEMO_INCIDENTS } from "@/lib/mock-data";
import type { Incident } from "@/lib/types";
import { buildAIInput, defaultFestivalContext, type ContextConfig } from "../context";
import type { AIRequestBody, AIResponseBody } from "../types";
import { validateAnalysis } from "../validator";
import { SYSTEM_PROMPT, buildUserContent } from "./prompt";
import { AIUnavailableError, getProvider } from "./provider";

// IncidentAIService + IncidentTriageService: citește datele reale, construiește intrarea,
// cheamă furnizorul, validează. Nu scrie nimic în baza de date: decizia de a salva o ia
// clientul (managerul aprobă), iar scrierea trece prin regulile existente ale tabelei incidents.

const COLUMNS = "id, description, zone_id, photo_url, reported_by, status, triage, team_id, history";

interface IncidentRow {
  id: string;
  description: string;
  zone_id: string;
  photo_url: string | null;
  reported_by: string;
  status: Incident["status"];
  triage: Incident["triage"];
  team_id: string | null;
  history: Incident["history"];
}

function fromRow(row: IncidentRow): Incident {
  return {
    id: row.id,
    description: row.description,
    zoneId: row.zone_id,
    photoUrl: row.photo_url,
    reportedBy: row.reported_by,
    status: row.status,
    triage: row.triage,
    teamId: row.team_id,
    history: row.history,
  };
}

function parseRadii(value: string | undefined) {
  const radii = (value ?? "50,150,400")
    .split(",")
    .map((item) => Number(item.trim()))
    .filter((item) => Number.isFinite(item) && item > 0);
  return radii.length > 0 ? radii.sort((a, b) => a - b) : [50, 150, 400];
}

function parseFestivalContext() {
  const raw = process.env.FESTIVAL_CONTEXT;
  if (!raw) return defaultFestivalContext();
  try {
    return { ...defaultFestivalContext(), profile: JSON.parse(raw) };
  } catch {
    return { ...defaultFestivalContext(), profile: raw };
  }
}

export function aiConfig(): ContextConfig {
  return {
    waveRadiiMeters: parseRadii(process.env.AI_WAVE_RADII_METERS),
    // Harta de simulare are 100 de unități lățime; 10 m/unitate = un festival de ~1 km.
    metersPerMapUnit: Number(process.env.FESTIVAL_METERS_PER_MAP_UNIT) || 10,
    festivalContext: parseFestivalContext(),
  };
}

async function loadIncidents(body: AIRequestBody): Promise<{ incidents: Incident[]; source: "supabase" | "client" }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (url && key) {
    const client = createClient(url, key, { auth: { persistSession: false } });
    const { data, error } = await client
      .from("incidents")
      .select(COLUMNS)
      .order("reported_at", { ascending: false })
      .limit(300)
      .abortSignal(AbortSignal.timeout(8000));
    if (error) throw new AIUnavailableError("Incidentele nu au putut fi citite din baza de date.", error.message);
    return { incidents: (data as IncidentRow[]).map(fromRow), source: "supabase" };
  }
  // Fără Supabase (mod demo local): lista vine din browser, altfel datele demo.
  return { incidents: Array.isArray(body.incidents) ? body.incidents : DEMO_INCIDENTS, source: "client" };
}

export async function analyzeIncident(body: AIRequestBody): Promise<AIResponseBody> {
  const provider = getProvider();
  let input;
  try {
    const { incidents } = await loadIncidents(body);
    const incident = incidents.find((item) => item.id === body.incident_id);
    if (!incident) return { ok: false, reason: "Incidentul nu există (încă) în baza de date. Poate nu s-a sincronizat." };
    input = buildAIInput(body, incident, incidents, aiConfig());
    if (!provider) return { ok: false, reason: "Analiza AI este dezactivată pe server (AI_PROVIDER=none).", input };

    const { output, model } = await provider.analyze(SYSTEM_PROMPT, buildUserContent(input));
    const result = validateAnalysis(output, input);
    if (!result.ok) return { ok: false, reason: result.reason, input };
    return { ok: true, analysis: result.analysis, provider: provider.name, model, input, corrections: result.corrections };
  } catch (error) {
    if (error instanceof AIUnavailableError) return { ok: false, reason: error.message, detail: error.detail, input };
    return { ok: false, reason: "Analiza AI a eșuat.", detail: error instanceof Error ? error.message : undefined, input };
  }
}
