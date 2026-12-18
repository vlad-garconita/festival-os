// Antetele de securitate pentru toate paginile (folosite în next.config.ts).
// CSP fără nonce: Next pune scripturi inline, deci 'unsafe-inline' rămâne, dar scripturile de pe alte
// domenii, iframe-urile străine, pluginurile și trimiterile de formulare în afară sunt blocate.

function supabaseOrigin(url: string | undefined) {
  try {
    return url ? new URL(url).origin : null;
  } catch {
    return null;
  }
}

export function contentSecurityPolicy({ dev, supabaseUrl }: { dev: boolean; supabaseUrl?: string }) {
  const supabase = supabaseOrigin(supabaseUrl);
  const supabaseHttp = supabase ?? "https://*.supabase.co";
  const supabaseWs = supabaseHttp.replace(/^https:/, "wss:");
  const directives = [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${supabaseHttp}`,
    "font-src 'self' data:",
    `connect-src 'self' ${supabaseHttp} ${supabaseWs}${dev ? " ws: wss:" : ""}`,
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    // În dezvoltare telefonul intră pe http://<ip-laptop>, deci nu forțăm https.
    ...(dev ? [] : ["upgrade-insecure-requests"]),
  ];
  return directives.join("; ");
}

export function securityHeaders({ dev, supabaseUrl }: { dev: boolean; supabaseUrl?: string }) {
  return [
    { key: "Content-Security-Policy", value: contentSecurityPolicy({ dev, supabaseUrl }) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // Field App-ul folosește camera (poze), microfonul (dictare, apel) și GPS-ul; restul e oprit.
    { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self), payment=(), usb=(), browsing-topics=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
  ];
}
