"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useIncidents } from "@/lib/incident-store";
import { MOBILE } from "@/lib/mobile";
import { FESTIVAL } from "@/lib/mock-data";
import { BrandLogo } from "./brand";

export const LINKS = [
  { href: "/command-center", label: "Centru de comandă" },
  { href: "/incidents", label: "Incidente" },
  { href: "/field", label: "Teren" },
  { href: "/audit", label: "Istoric" },
];

export function AppHeader() {
  const pathname = usePathname();
  const { error, live, online, pendingReports } = useIncidents();
  // Teren are navigarea lui; Centrul de comandă, Incidente și Istoric folosesc rama cu bară laterală (components/shell).
  if (MOBILE || pathname.startsWith("/field") || pathname === "/command-center" || pathname.startsWith("/incidents") || pathname.startsWith("/audit")) return null;

  return (
    <header className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-line px-5 py-3">
      <div className="flex items-center gap-4">
        <Link href="/command-center" aria-label="FESTIVAL OS, Centru de comandă">
          <BrandLogo className="h-7 w-auto" priority />
        </Link>
        <span className="hidden text-sm text-muted sm:inline">
          {FESTIVAL.name}, {FESTIVAL.day.toLowerCase()}
        </span>
      </div>
      <nav aria-label="Navigare principală" className="-mx-2 flex max-w-full gap-1 overflow-x-auto">
        {LINKS.map((link) => {
          const active = pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={`shrink-0 rounded px-2 sm:px-3 py-2 text-sm font-medium ${active ? "bg-raised text-ink" : "text-muted hover:text-ink"}`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
      {error && (
        <p role="alert" className="w-full text-sm text-high">
          {error}
        </p>
      )}
      {!online && (
        <p role="status" className="w-full text-sm text-high">
          Fără conexiune. Vezi ultimele date primite.
        </p>
      )}
      {pendingReports.length > 0 && (
        <p role="status" className="w-full text-sm text-muted">
          {pendingReports.length === 1
            ? "1 raport salvat pe telefon, se trimite când revine conexiunea."
            : `${pendingReports.length} rapoarte salvate pe telefon, se trimit când revine conexiunea.`}
        </p>
      )}
      {!live && <p className="w-full text-sm text-muted">Date locale: modificările se văd doar în fereastra asta.</p>}
    </header>
  );
}
