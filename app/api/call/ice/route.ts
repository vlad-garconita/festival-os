// GET /api/call/ice — serverele ICE pentru apelurile de incident (WebRTC).
// STUN e public și gratuit. TURN (necesar când telefoanele sunt pe rețele mobile / NAT strict)
// vine DOAR din variabile de mediu de pe server, ca datele de acces să nu stea în codul din browser.
//   TURN_URLS="turn:turn.exemplu.ro:3478?transport=udp,turns:turn.exemplu.ro:5349"
//   TURN_USERNAME=...   TURN_CREDENTIAL=...

import { securityLog } from "@/lib/security/log";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { clientKey, json, sameOrigin } from "@/lib/security/request";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  // Datele TURN se dau doar paginilor noastre, și nu oricât de des.
  const client = clientKey(request);
  if (!sameOrigin(request)) return json({ iceServers: [], turn: false }, 403);
  const limit = await checkRateLimit(client, [{ name: "ice", limit: 30, windowMs: 60_000 }]);
  if (!limit.ok) {
    securityLog("limita_depasita", { route: "/api/call/ice", result: "refuzat", client, rule: limit.rule });
    return json({ iceServers: [], turn: false }, 429, { "retry-after": String(limit.retryAfter) });
  }

  const iceServers: RTCIceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
  const urls = (process.env.TURN_URLS ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (urls.length > 0 && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
    iceServers.push({ urls, username: process.env.TURN_USERNAME, credential: process.env.TURN_CREDENTIAL });
  }
  return json({ iceServers, turn: iceServers.length > 1 });
}
