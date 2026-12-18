// Rulează o dată, la pornirea serverului: semnalează configurarea greșită fără să afișeze valori.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { envWarnings } = await import("./lib/security/env");
  for (const warning of envWarnings()) console.warn(`[FESTIVAL OS · configurare] ${warning}`);
}
