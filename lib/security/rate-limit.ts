// Limitarea cererilor pentru rutele AI.
// Cu UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN numărătoarea e comună tuturor instanțelor (Vercel).
// Fără ele, sau dacă Upstash nu răspunde, se numără în memoria instanței: mai slab, dar tot limitează.

export interface RateRule {
  /** numele limitei, apare în cheie și în loguri */
  name: string;
  limit: number;
  windowMs: number;
}

export interface RateResult {
  ok: boolean;
  /** câte secunde mai sunt până se poate reîncerca */
  retryAfter: number;
  rule: string;
  store: "upstash" | "memorie";
}

type Counter = (key: string, windowMs: number) => Promise<number>;

/** Contor cu fereastră fixă în memorie. `now` se poate injecta în teste. */
export function createMemoryCounter(now: () => number = Date.now): Counter {
  const counts = new Map<string, { count: number; expires: number }>();
  return async (key, windowMs) => {
    const time = now();
    if (counts.size > 10_000) {
      for (const [stored, entry] of counts) if (entry.expires <= time) counts.delete(stored);
    }
    const entry = counts.get(key);
    if (!entry || entry.expires <= time) {
      counts.set(key, { count: 1, expires: time + windowMs });
      return 1;
    }
    entry.count += 1;
    return entry.count;
  };
}

const memory = createMemoryCounter();

function upstashCounter(): Counter | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return async (key, windowMs) => {
    const response = await fetch(`${url.replace(/\/$/, "")}/pipeline`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify([
        ["INCR", key],
        ["PEXPIRE", key, String(windowMs), "NX"],
      ]),
      signal: AbortSignal.timeout(1500),
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Upstash ${response.status}`);
    const body = (await response.json()) as { result?: unknown }[];
    const count = Number(body[0]?.result);
    if (!Number.isFinite(count)) throw new Error("Upstash: răspuns necunoscut");
    return count;
  };
}

/**
 * Verifică toate regulile pentru același client. Prima regulă depășită oprește cererea.
 * `counter` se poate injecta în teste.
 */
export async function checkRateLimit(client: string, rules: RateRule[], counter?: Counter, now: number = Date.now()): Promise<RateResult> {
  const shared = counter ? null : upstashCounter();
  let store: RateResult["store"] = counter || !shared ? "memorie" : "upstash";
  for (const rule of rules) {
    const windowStart = Math.floor(now / rule.windowMs);
    const key = `fos:rl:${rule.name}:${client}:${windowStart}`;
    let count: number;
    try {
      count = await (counter ?? shared ?? memory)(key, rule.windowMs);
    } catch {
      store = "memorie";
      count = await memory(key, rule.windowMs);
    }
    if (count > rule.limit) {
      const retryAfter = Math.max(1, Math.ceil(((windowStart + 1) * rule.windowMs - now) / 1000));
      return { ok: false, retryAfter, rule: rule.name, store };
    }
  }
  return { ok: true, retryAfter: 0, rule: "", store };
}

/** Analiza unui incident: 10 cereri pe minut pentru fiecare client. */
export const INCIDENT_AI_LIMITS: RateRule[] = [{ name: "ai-incident", limit: 10, windowMs: 60_000 }];

/** Raportul zilei e mai scump: 3 pe minut și 20 pe oră. */
export const AUDIT_AI_LIMITS: RateRule[] = [
  { name: "ai-audit-min", limit: 3, windowMs: 60_000 },
  { name: "ai-audit-ora", limit: 20, windowMs: 3_600_000 },
];
