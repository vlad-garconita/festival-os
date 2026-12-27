// Aplicația de iPhone (Capacitor) e un build separat al Field App-ului, făcut cu NEXT_PUBLIC_MOBILE=1.
// Paginile ei sunt fișierele `page.mobile.tsx`; codul stă în aplicație, fără server Next.

export const MOBILE = process.env.NEXT_PUBLIC_MOBILE === "1";

/** Site-ul publicat: de aici vin rutele AI, serverele de apel și Centrul de comandă. */
export const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://festival-os-eta.vercel.app";

// Fișierele statice nu pot avea adrese dinamice (/field/incident/<id>), deci în aplicație id-ul e parametru.
export function incidentHref(id: string, mobile = MOBILE) {
  return mobile ? `/field/incident?id=${encodeURIComponent(id)}` : `/field/incident/${encodeURIComponent(id)}`;
}

export function callHref(id: string, mobile = MOBILE) {
  return mobile ? `/field/call?id=${encodeURIComponent(id)}` : `/field/call/${encodeURIComponent(id)}`;
}

/** Pagini care nu sunt în aplicația de iPhone (Centrul de comandă, confidențialitate): acolo se deschid în Safari. */
export function siteHref(path: string, mobile = MOBILE) {
  return mobile ? `${SITE}${path}` : path;
}
