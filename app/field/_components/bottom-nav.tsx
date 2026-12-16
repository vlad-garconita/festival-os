"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useFieldSession } from "@/lib/field/session";
import { useMagnetic } from "./ui/use-magnetic";

const ICONS = {
  home: "M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z",
  tasks: "M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2",
  report: "M12 5v14M5 12h14",
  map: "M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14",
  profile: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0",
};

type Item = { href: string; label: string; icon: keyof typeof ICONS };

const HOME: Item = { href: "/field", label: "Acasă", icon: "home" };
const TASKS: Item = { href: "/field/tasks", label: "Sarcini", icon: "tasks" };
const APPROVALS: Item = { href: "/field/manager", label: "Aprobări", icon: "tasks" };
const RIGHT: Item[] = [
  { href: "/field/map", label: "Hartă", icon: "map" },
  { href: "/field/profile", label: "Profil", icon: "profile" },
];

function isActive(pathname: string, href: string) {
  return href === "/field" ? pathname === "/field" : pathname.startsWith(href);
}

function Icon({ path, className = "size-6", strokeWidth = 1.8 }: { path: string; className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={path} />
    </svg>
  );
}

function NavLink({ item, active }: { item: Item; active: boolean }) {
  const ref = useMagnetic<HTMLAnchorElement>(0.25);
  return (
    <Link
      ref={ref}
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`mbtn relative min-h-14! flex-col gap-1! rounded-2xl! px-0! text-[11px] font-semibold ${active ? "text-ink" : "text-muted"}`}
    >
      <Icon path={ICONS[item.icon]} />
      {item.label}
      {active && <span aria-hidden className="absolute bottom-1 h-1 w-6 rounded-full bg-[var(--cyan)] shadow-[0_0_12px_var(--cyan)]" />}
    </Link>
  );
}

function ReportFab({ active }: { active: boolean }) {
  const ref = useMagnetic<HTMLAnchorElement>(0.4);
  return (
    <Link
      ref={ref}
      href="/field/report"
      aria-label="Raportează incident"
      aria-current={active ? "page" : undefined}
      className="-mt-5 flex shrink-0 flex-col items-center gap-1 text-[11px] font-semibold"
    >
      <span className="report-fab grid size-14 place-items-center rounded-2xl">
        <Icon path={ICONS.report} className="size-7" strokeWidth={2.6} />
      </span>
      <span className={active ? "text-[var(--cyan)]" : "text-muted"}>Raportează</span>
    </Link>
  );
}

export function BottomNav() {
  const pathname = usePathname();
  const { isManager } = useFieldSession();
  const left = [HOME, isManager ? APPROVALS : TASKS];

  return (
    <nav aria-label="Navigare aplicație de teren" className="fixed inset-x-0 bottom-0 z-30 px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
      <div className="glass-float mx-auto grid max-w-md grid-cols-[1fr_1fr_5rem_1fr_1fr] items-center rounded-[26px] px-2 py-1.5">
        {left.map((item) => (
          <NavLink key={item.href} item={item} active={isActive(pathname, item.href)} />
        ))}
        <div className="flex justify-center">
          <ReportFab active={pathname === "/field/report"} />
        </div>
        {RIGHT.map((item) => (
          <NavLink key={item.href} item={item} active={isActive(pathname, item.href)} />
        ))}
      </div>
    </nav>
  );
}
