// GET /api/call/ice — serverele ICE pentru apelurile de incident (WebRTC).
// STUN e public și gratuit. TURN (necesar când telefoanele sunt pe rețele mobile / NAT strict)
// vine DOAR din variabile de mediu de pe server, ca datele de acces să nu stea în codul din browser.
//   TURN_URLS="turn:turn.exemplu.ro:3478?transport=udp,turns:turn.exemplu.ro:5349"
//   TURN_USERNAME=...   TURN_CREDENTIAL=...

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  const iceServers: RTCIceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
  const urls = (process.env.TURN_URLS ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (urls.length > 0 && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
    iceServers.push({ urls, username: process.env.TURN_USERNAME, credential: process.env.TURN_CREDENTIAL });
  }
  return Response.json({ iceServers, turn: iceServers.length > 1 }, { headers: { "cache-control": "no-store" } });
}
