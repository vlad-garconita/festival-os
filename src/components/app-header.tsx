"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FESTIVAL } from "@/lib/festival";

const LINKS = [
  { href: "/command", label: "Centru de comandă" },
  { href: "/field", label: "Teren" },
];

export function AppHeader() {
  const pathname = usePathname();

  return (
    <header className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-b border-line px-5 py-3">
      <div className="flex items-baseline gap-4">
        <span className="font-sign text-2xl font-extrabold">FESTIVAL OS</span>
        <span className="hidden text-sm text-muted sm:inline">
          {FESTIVAL.name}, {FESTIVAL.day.toLowerCase()}
        </span>
      </div>
      <nav aria-label="Navigare principală" className="flex gap-1">
        {LINKS.map((link) => {
          const active = pathname.startsWith(link.href);
          return (
            <Link
              key={link.href}
              href={link.href}
              aria-current={active ? "page" : undefined}
              className={`rounded px-3 py-2 text-sm font-medium ${active ? "bg-raised text-ink" : "text-muted hover:text-ink"}`}
            >
              {link.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
