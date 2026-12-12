import { analyzeIncident, parseRequest } from "@/lib/ai/server/service";

// POST /api/ai/incident — AI Incident Manager (INITIAL_TRIAGE, MANAGER_OVERRIDE, WAVE_ESCALATION_OR_REROUTE).
// Rulează doar pe server; cheia API nu ajunge niciodată în browser.
// Răspunde mereu cu JSON { ok: true, analysis } sau { ok: false, reason }: aplicația nu cade dacă AI-ul cade.

export const runtime = "nodejs";
export const maxDuration = 60;

// Limită simplă per instanță (suficientă pentru demo; în producție, un rate limiter partajat).
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 20;
const hits = new Map<string, number[]>();

function rateLimited(key: string) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((at) => now - at < WINDOW_MS);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > MAX_PER_WINDOW;
}

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (rateLimited(ip)) {
    return Response.json({ ok: false, reason: "Prea multe analize într-un minut. Reîncearcă imediat." }, { status: 429 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ ok: false, reason: "Cerere invalidă (JSON)." }, { status: 400 });
  }

  const body = parseRequest(raw);
  if (typeof body === "string") return Response.json({ ok: false, reason: body }, { status: 400 });

  const result = await analyzeIncident(body);
  return Response.json(result, { status: 200 });
}
