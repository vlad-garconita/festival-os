"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ICONS = {
  home: "M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z",
  tasks: "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2",
  report: "M12 5v14M5 12h14",
  map: "M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14",
  profile: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0",
};

const ITEMS: { href: string; label: string; icon: keyof typeof ICONS; primary?: boolean }[] = [
  { href: "/field", label: "Acasă", icon: "home" },
  { href: "/field/tasks", label: "Sarcini", icon: "tasks" },
  { href: "/field/report", label: "Raportează", icon: "report", primary: true },
  { href: "/field/map", label: "Hartă", icon: "map" },
  { href: "/field/profile", label: "Profil", icon: "profile" },
];

function isActive(pathname: string, href: string) {
  return href === "/field" ? pathname === "/field" : pathname.startsWith(href);
}

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Navigare aplicație de teren"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-night/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
    >
      <ul className="mx-auto grid max-w-md grid-cols-5">
        {ITEMS.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors ${
                  active ? "text-ink" : "text-muted"
                }`}
              >
                {item.primary ? (
                  <span
                    className={`-mt-6 grid size-14 place-items-center rounded-full border-4 border-night shadow-lg transition-transform active:scale-95 ${
                      active ? "bg-white text-night" : "bg-ink text-night"
                    }`}
                  >
                    <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden>
                      <path d={ICONS[item.icon]} />
                    </svg>
                  </span>
                ) : (
                  <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d={ICONS[item.icon]} />
                  </svg>
                )}
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
