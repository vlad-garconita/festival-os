import { createHash } from "node:crypto";

// Verificări comune pentru cererile care ajung la rutele API.

/** Platforma din fața aplicației, care scrie antetul de IP. Necunoscută în producție = nu credem niciun antet. */
export function trustedProxy(env: Record<string, string | undefined> = process.env): "netlify" | "vercel" | "local" | "none" {
  if (env.TRUSTED_PROXY === "netlify") return "netlify";
  if (env.TRUSTED_PROXY === "vercel" || env.VERCEL === "1") return "vercel";
  if (env.NODE_ENV !== "production") return "local";
  return "none";
}

/**
 * IP-ul clientului, doar din antetul scris de platformă (clientul nu-l poate inventa acolo).
 * Netlify (TRUSTED_PROXY=netlify): x-nf-client-connection-ip. Vercel (VERCEL=1, setat de Vercel): x-real-ip / x-forwarded-for.
 * Producție fără platformă cunoscută: o singură găleată comună, ca un antet fals să nu ocolească limitele.
 */
export function clientIp(request: Request) {
  const proxy = trustedProxy();
  if (proxy === "netlify") return request.headers.get("x-nf-client-connection-ip")?.trim() || "unknown";
  if (proxy === "none") return "shared";
  return (
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local"
  );
}

/** Identificator pentru limite și loguri: IP-ul trecut prin hash, ca logurile să nu păstreze IP-uri. */
export function clientKey(request: Request) {
  return createHash("sha256").update(clientIp(request)).digest("hex").slice(0, 16);
}

/**
 * Cererea vine de pe site-ul nostru? Oprește alte site-uri care ar folosi rutele din browserul vizitatorului (CSRF).
 * Un script (curl) poate trimite orice antet, deci asta nu ține loc de autentificare: limitele rămân obligatorii.
 */
export function sameOrigin(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export type JsonRead = { ok: true; value: unknown } | { ok: false; status: 400 | 413 | 415; reason: string };

/** Citește corpul JSON, dar se oprește după `maxBytes`: un corp uriaș nu ajunge întreg în memorie. */
export async function readJson(request: Request, maxBytes: number): Promise<JsonRead> {
  const type = request.headers.get("content-type") ?? "";
  if (!type.toLowerCase().includes("application/json")) return { ok: false, status: 415, reason: "Cererea trebuie trimisă ca JSON." };

  const tooLarge = { ok: false as const, status: 413 as const, reason: "Cererea e prea mare." };
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) return tooLarge;

  let text = "";
  if (request.body) {
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return tooLarge;
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  }

  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400, reason: "Cerere invalidă (JSON)." };
  }
}

/** Răspuns JSON care nu se păstrează în cache. */
export function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });
}
