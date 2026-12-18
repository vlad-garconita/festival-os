import { AI_INCIDENT_MAX_BYTES, parseRequest } from "@/lib/ai/request";
import { analyzeIncident } from "@/lib/ai/server/service";
import { aiEnvProblem } from "@/lib/security/env";
import { securityLog } from "@/lib/security/log";
import { checkRateLimit, INCIDENT_AI_LIMITS } from "@/lib/security/rate-limit";
import { clientKey, json, readJson, sameOrigin } from "@/lib/security/request";

// POST /api/ai/incident — AI Incident Manager (INITIAL_TRIAGE, MANAGER_OVERRIDE, WAVE_ESCALATION_OR_REROUTE).
// Rulează doar pe server; cheia API nu ajunge niciodată în browser.
// AI-ul doar RECOMANDĂ: ruta nu scrie nimic în baza de date. Răspunde mereu cu JSON { ok, ... }.

export const runtime = "nodejs";
export const maxDuration = 60;

const ROUTE = "/api/ai/incident";

export async function POST(request: Request) {
  const client = clientKey(request);

  if (!sameOrigin(request)) {
    securityLog("cerere_respinsa", { route: ROUTE, result: "refuzat", client, why: "origine străină" });
    return json({ ok: false, reason: "Cerere refuzată." }, 403);
  }

  const limit = await checkRateLimit(client, INCIDENT_AI_LIMITS);
  if (!limit.ok) {
    securityLog("limita_depasita", { route: ROUTE, result: "refuzat", client, rule: limit.rule, store: limit.store });
    return json({ ok: false, reason: "Prea multe analize într-un minut. Reîncearcă imediat." }, 429, { "retry-after": String(limit.retryAfter) });
  }

  const read = await readJson(request, AI_INCIDENT_MAX_BYTES);
  if (!read.ok) {
    securityLog(read.status === 413 ? "cerere_prea_mare" : "cerere_respinsa", { route: ROUTE, result: "refuzat", client, status: read.status });
    return json({ ok: false, reason: read.reason }, read.status);
  }

  const body = parseRequest(read.value);
  if (typeof body === "string") {
    securityLog("cerere_respinsa", { route: ROUTE, result: "refuzat", client, why: body });
    return json({ ok: false, reason: body }, 400);
  }

  const missing = aiEnvProblem();
  if (missing) {
    securityLog("ai_neconfigurat", { route: ROUTE, result: "eroare", client, why: missing });
    return json({ ok: false, reason: "Analiza AI nu este configurată pe server. Managerul poate lucra manual." }, 503);
  }

  const result = await analyzeIncident(body);
  if (result.ok) {
    securityLog("ai_recomandare", { route: ROUTE, result: "permis", client, mode: body.mode, incident: body.incident_id, severity: result.analysis.severity, model: result.model });
    // Browserul primește doar recomandarea; intrarea completă trimisă modelului rămâne pe server.
    const { input: _input, ...recommendation } = result;
    void _input;
    return json(recommendation);
  }
  securityLog(result.detail ? "ai_eroare" : "ai_raspuns_respins", { route: ROUTE, result: "eroare", client, mode: body.mode, why: result.reason, detail: result.detail });
  // Detaliile tehnice ale furnizorului rămân în log, nu ajung la utilizator.
  return json({ ok: false, reason: result.reason });
}
