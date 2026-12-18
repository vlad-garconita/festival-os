import { z } from "zod";
import { generateAuditInsights } from "@/lib/ai/server/audit-insights";
import { AIUnavailableError } from "@/lib/ai/server/provider";
import { aiEnvProblem } from "@/lib/security/env";
import { securityLog } from "@/lib/security/log";
import { AUDIT_AI_LIMITS, checkRateLimit } from "@/lib/security/rate-limit";
import { clientKey, json, readJson, sameOrigin } from "@/lib/security/request";

// POST /api/ai/audit — AI Operational Insights pentru o zi de festival.
// Primește faptele calculate din Supabase (fără date personale), întoarce concluzii verificate.
// Cheia API rămâne pe server. AI-ul nu modifică nimic. Răspunde mereu cu { ok: true, ... } sau { ok: false, reason }.

export const runtime = "nodejs";
export const maxDuration = 60;

const ROUTE = "/api/ai/audit";
const MAX_BYTES = 200_000;

// Forma minimă a faptelor zilei; restul câmpurilor sunt date pe care modelul le citește ca text.
const Facts = z.looseObject({
  evidence_ids: z.array(z.string().max(120)).max(5000),
  overview: z.looseObject({ total: z.number().optional() }).optional(),
});

export async function POST(request: Request) {
  const client = clientKey(request);

  if (!sameOrigin(request)) {
    securityLog("cerere_respinsa", { route: ROUTE, result: "refuzat", client, why: "origine străină" });
    return json({ ok: false, reason: "Cerere refuzată." }, 403);
  }

  const limit = await checkRateLimit(client, AUDIT_AI_LIMITS);
  if (!limit.ok) {
    securityLog("limita_depasita", { route: ROUTE, result: "refuzat", client, rule: limit.rule, store: limit.store });
    return json({ ok: false, reason: "Prea multe analize. Reîncearcă peste un minut." }, 429, { "retry-after": String(limit.retryAfter) });
  }

  const read = await readJson(request, MAX_BYTES);
  if (!read.ok) {
    securityLog(read.status === 413 ? "cerere_prea_mare" : "cerere_respinsa", { route: ROUTE, result: "refuzat", client, status: read.status });
    return json({ ok: false, reason: read.status === 413 ? "Datele zilei sunt prea mari pentru o analiză." : read.reason }, read.status);
  }

  const parsed = Facts.safeParse(read.value);
  if (!parsed.success) {
    securityLog("cerere_respinsa", { route: ROUTE, result: "refuzat", client, why: "fapte invalide" });
    return json({ ok: false, reason: "Lipsesc faptele zilei." }, 400);
  }
  if (parsed.data.overview?.total === 0) {
    return json({ ok: false, reason: "Nu există incidente în selecție: nu există date de analizat." });
  }

  const missing = aiEnvProblem();
  if (missing) {
    securityLog("ai_neconfigurat", { route: ROUTE, result: "eroare", client, why: missing });
    return json({ ok: false, reason: "Analiza AI nu este configurată pe server." }, 503);
  }

  try {
    const result = await generateAuditInsights(parsed.data);
    securityLog("ai_recomandare", { route: ROUTE, result: "permis", client, model: result.model, rejected: result.insights.rejected.length });
    return json({ ok: true, ...result, generatedAt: new Date().toISOString() });
  } catch (error) {
    const known = error instanceof AIUnavailableError;
    securityLog("ai_eroare", { route: ROUTE, result: "eroare", client, why: known ? error.message : "neașteptată", detail: known ? error.detail : undefined });
    return json({ ok: false, reason: known ? error.message : "Eroare neașteptată la analiza AI." });
  }
}
