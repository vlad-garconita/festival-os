import { generateAuditInsights } from "@/lib/ai/server/audit-insights";
import { AIUnavailableError } from "@/lib/ai/server/provider";

// POST /api/ai/audit — AI Operational Insights pentru o zi de festival.
// Primește faptele calculate din Supabase (fără date personale), întoarce concluzii verificate.
// Cheia API rămâne pe server. Răspunde mereu cu { ok: true, ... } sau { ok: false, reason }.

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_BYTES = 200_000;
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 6;
const hits = new Map<string, number[]>();

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((time) => now - time < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (recent.length > MAX_PER_WINDOW) {
    return Response.json({ ok: false, reason: "Prea multe analize într-un minut. Reîncearcă imediat." }, { status: 429 });
  }

  const text = await request.text();
  if (text.length > MAX_BYTES) return Response.json({ ok: false, reason: "Datele zilei sunt prea mari pentru o analiză." }, { status: 413 });
  let facts: unknown;
  try {
    facts = JSON.parse(text);
  } catch {
    return Response.json({ ok: false, reason: "Cerere invalidă (JSON)." }, { status: 400 });
  }
  if (!facts || typeof facts !== "object" || Array.isArray(facts) || !Array.isArray((facts as Record<string, unknown>).evidence_ids)) {
    return Response.json({ ok: false, reason: "Lipsesc faptele zilei." }, { status: 400 });
  }
  if (((facts as Record<string, unknown>).overview as { total?: number } | undefined)?.total === 0) {
    return Response.json({ ok: false, reason: "Nu există incidente în selecție: nu există date de analizat." }, { status: 200 });
  }

  try {
    const result = await generateAuditInsights(facts as Record<string, unknown>);
    return Response.json({ ok: true, ...result, generatedAt: new Date().toISOString() });
  } catch (error) {
    const reason = error instanceof AIUnavailableError ? error.message : "Eroare neașteptată la analiza AI.";
    return Response.json({ ok: false, reason }, { status: 200 });
  }
}
