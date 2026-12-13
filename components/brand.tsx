import Image from "next/image";

// Logo-urile FESTIVAL OS. `unoptimized`: același URL peste tot, deci imaginea vine din cache
// (contează la tipărirea raportului, care nu așteaptă încărcarea).

/** Logo-ul mare (wordmark-ul FOS). Dimensiunea se dă prin className, ex. „h-7 w-auto”. */
export function BrandLogo({ className = "h-7 w-auto", priority = false }: { className?: string; priority?: boolean }) {
  return <Image src="/brand/fos-logo.png" alt="FESTIVAL OS" width={960} height={272} unoptimized priority={priority} className={className} />;
}

/** Logo-ul mic (iconița aplicației). */
export function BrandIcon({ className = "size-9" }: { className?: string }) {
  return <Image src="/brand/fos-icon-192.png" alt="" width={192} height={192} unoptimized className={className} />;
}
