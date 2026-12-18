"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentType, ReactNode, SVGProps } from "react";
import { LINKS } from "@/components/app-header";
import { BrandIcon, BrandLogo } from "@/components/brand";
import { Badge } from "@/components/ui/badge";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import { DIRECTOR, directorCode } from "@/lib/director";
import { useIncidents } from "@/lib/incident-store";
import { FESTIVAL } from "@/lib/mock-data";
import { AlertIcon, BellIcon, DashboardIcon, HistoryIcon, PhoneIcon, ShieldIcon, UserIcon } from "./icons";

// Rama paginilor de birou: bara laterală (navigarea aplicației) și antetul cu starea festivalului,
// conexiunea, notificările și rolul. Înlocuiește antetul comun pe Centru de comandă, Incidente și Istoric.

const ICONS: Record<string, ComponentType<SVGProps<SVGSVGElement>>> = {
  "/command-center": DashboardIcon,
  "/incidents": AlertIcon,
  "/field": PhoneIcon,
  "/audit": HistoryIcon,
};

const ROUND =
  "cc-lift cc-press relative grid size-11 place-items-center rounded-full border border-hairline bg-white/[0.06] text-fg-muted backdrop-blur-md hover:bg-white/[0.1] hover:text-fg";

function Rail() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navigare principală"
      className="ds-glass cc-in sticky top-3 hidden w-[4.25rem] shrink-0 flex-col items-center gap-2 self-start py-3 [--cc-i:0] md:flex lg:self-stretch"
    >
      <Link href="/command-center" aria-label="FESTIVAL OS, Centru de comandă" className="mb-3 grid size-11 place-items-center">
        <BrandIcon className="size-9 rounded-xl" />
      </Link>
      {LINKS.map((link) => {
        const Icon = ICONS[link.href] ?? DashboardIcon;
        const active = pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            aria-label={link.label}
            className={`cc-rail-link cc-press relative grid size-11 place-items-center rounded-2xl text-xl transition-colors duration-200 ${
              active
                ? "border border-hairline-strong bg-white/[0.1] text-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]"
                : "text-fg-subtle hover:bg-white/[0.06] hover:text-fg"
            }`}
          >
            <Icon />
            <span className="cc-rail-tip pointer-events-none absolute left-[calc(100%+0.75rem)] top-1/2 z-20 whitespace-nowrap rounded-lg border border-hairline bg-glass-strong px-2.5 py-1 text-xs font-medium text-fg shadow-lg">
              {link.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}

/** Pe telefon și tabletă îngustă, aceeași navigare stă sub antet, pe un rând care derulează. */
function MobileNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Navigare principală" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5 md:hidden">
      {LINKS.map((link) => {
        const Icon = ICONS[link.href] ?? DashboardIcon;
        const active = pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`cc-press flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-medium ${
              active ? "border-hairline-strong bg-white/[0.1] text-fg" : "border-hairline bg-white/[0.03] text-fg-muted"
            }`}
          >
            <Icon className="text-base" />
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

interface Notice {
  id: string;
  text: string;
  tone: StatusTone;
}

function useNotices(): Notice[] {
  const { error, live, online, pendingReports } = useIncidents();
  const notices: Notice[] = [];
  if (error) notices.push({ id: "error", text: error, tone: "critical" });
  if (!online)
    notices.push({
      id: "offline",
      text: "Fără conexiune. Vezi ultimele date primite.",
      tone: "high",
    });
  if (pendingReports.length > 0) {
    notices.push({
      id: "pending",
      text:
        pendingReports.length === 1
          ? "1 raport salvat pe telefon, se trimite când revine conexiunea."
          : `${pendingReports.length} rapoarte salvate pe telefon, se trimit când revine conexiunea.`,
      tone: "medium",
    });
  }
  if (!live)
    notices.push({
      id: "local",
      text: "Date locale: modificările se văd doar în fereastra asta.",
      tone: "low",
    });
  return notices;
}

function Popover({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <div id={id} popover="auto" className="cc-popover ds-glass">
      <div className="border-b border-hairline px-4 py-3 text-sm font-semibold">{title}</div>
      <div className="px-4 py-3">{children}</div>
    </div>
  );
}

function Notifications() {
  const notices = useNotices();
  const important = notices.filter((notice) => notice.tone === "critical" || notice.tone === "high").length;
  return (
    <>
      <button
        type="button"
        popoverTarget="cc-notices"
        aria-label={notices.length === 0 ? "Notificări: nimic nou" : `Notificări: ${notices.length}`}
        className={`${ROUND} text-lg`}
      >
        <BellIcon />
        {notices.length > 0 && (
          <span
            aria-hidden
            className={`absolute -right-0.5 -top-0.5 grid min-w-5 place-items-center rounded-full px-1 text-[11px] font-bold leading-5 tabular-nums ${
              important > 0 ? "bg-high text-[#1a1203]" : "bg-white/85 text-bg"
            }`}
          >
            {notices.length}
          </span>
        )}
      </button>
      <Popover id="cc-notices" title="Notificări">
        {notices.length === 0 ? (
          <p className="text-sm text-fg-muted">Nimic nou. Conexiunea și rapoartele sunt în regulă.</p>
        ) : (
          <ul className="space-y-3">
            {notices.map((notice) => (
              <li key={notice.id} className="flex gap-2.5 text-sm leading-snug">
                <StatusDot tone={notice.tone} className="mt-1.5" />
                <span className={notice.tone === "critical" ? "text-critical" : "text-fg"}>{notice.text}</span>
              </li>
            ))}
          </ul>
        )}
      </Popover>
    </>
  );
}

function Profile() {
  const director = directorCode.useValue();
  return (
    <>
      <button type="button" popoverTarget="cc-profile" aria-label="Rolul pe acest dispozitiv" className={`${ROUND} text-lg`}>
        {director ? <ShieldIcon className="text-accent" /> : <UserIcon />}
      </button>
      <Popover id="cc-profile" title={director ? DIRECTOR : "Dispecerat"}>
        <p className="text-sm leading-relaxed text-fg-muted">
          {director
            ? "Codul de director e salvat pe acest dispozitiv. Poți modifica, muta, închide și șterge orice incident."
            : "Aplicația nu are conturi. Aprobările se fac din detaliile incidentului; acțiunile directorului cer codul lui."}
        </p>
        {director && (
          <button
            type="button"
            onClick={() => directorCode.write(null)}
            className="cc-press mt-3 rounded-full border border-hairline px-3.5 py-2 text-sm font-medium text-fg hover:bg-white/[0.06]"
          >
            Ieși din rolul de director
          </button>
        )}
      </Popover>
    </>
  );
}

function Connection({ live, online, age }: { live: boolean; online: boolean; age?: string | null }) {
  const state: {
    label: string;
    detail: string;
    tone: StatusTone;
    live: boolean;
  } = !live
    ? {
        label: "Date locale",
        detail: "doar în această fereastră",
        tone: "low",
        live: false,
      }
    : online
      ? {
          label: "Live",
          detail: "actualizare în timp real",
          tone: "done",
          live: true,
        }
      : {
          label: "Fără conexiune",
          detail: age ?? "ultimele date primite",
          tone: "high",
          live: false,
        };
  return (
    <p
      role="status"
      title={state.detail}
      className="flex h-11 items-center gap-2 rounded-full border border-hairline bg-white/[0.06] px-4 text-sm backdrop-blur-md"
    >
      <StatusDot tone={state.tone} live={state.live} />
      <span className="whitespace-nowrap font-semibold">{state.label}</span>
      <span className="sr-only">, {state.detail}</span>
    </p>
  );
}

interface TopBarProps {
  /** titlul paginii; fără el, pagina își pune singură titlul (h1) mai jos */
  title?: string;
  /** de când sunt datele, când conexiunea lipsește */
  age?: string | null;
}

function TopBar({ title, age }: TopBarProps) {
  const { error, live, online } = useIncidents();
  const festival = `${FESTIVAL.name}, ${FESTIVAL.day.toLowerCase()}`;
  return (
    <header className="cc-in flex flex-col gap-3 [--cc-i:0] in-[:fullscreen]:hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex min-w-0 items-center gap-4">
          <Link href="/command-center" aria-label="FESTIVAL OS, Centru de comandă" className="shrink-0">
            <BrandLogo className="h-6 w-auto sm:h-7" priority />
          </Link>
          <span aria-hidden className="hidden h-9 w-px bg-hairline sm:block" />
          <div className="min-w-0">
            {title ? (
              <>
                <h1 className="text-xl font-semibold tracking-[-0.01em] text-fg sm:text-2xl">{title}</h1>
                <p className="truncate text-sm text-fg-subtle">{festival}</p>
              </>
            ) : (
              <p className="truncate text-sm font-medium text-fg-muted">{festival}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge className="hidden sm:inline-flex">Date simulate</Badge>
          <Connection live={live} online={online} age={age} />
          <Notifications />
          <Profile />
        </div>
      </div>
      <MobileNav />
      {/* Ce nu poate aștepta un click pe clopoțel rămâne vizibil. */}
      {error && (
        <p role="alert" className="rounded-2xl border border-critical/35 bg-critical/10 px-4 py-2.5 text-sm text-critical">
          {error}
        </p>
      )}
      {!online && (
        <p role="status" className="rounded-2xl border border-high/35 bg-high/10 px-4 py-2.5 text-sm text-high">
          Fără conexiune. Vezi ultimele date primite.
        </p>
      )}
    </header>
  );
}

interface AppShellProps extends TopBarProps {
  children: ReactNode;
}

/**
 * Rama paginilor de birou (Centru de comandă, Incidente, Istoric): bara laterală cu navigarea și antetul
 * cu starea festivalului, conexiunea, notificările și rolul. Se pune direct în `main`, care e `flex`.
 */
export function AppShell({ title, age, children }: AppShellProps) {
  return (
    <>
      <Rail />
      <div className="flex min-w-0 flex-1 flex-col gap-3 lg:min-h-0">
        <TopBar title={title} age={age} />
        {children}
      </div>
    </>
  );
}

/** Clasele pentru `main`: tema de sticlă și rama cu bară laterală. */
export const SHELL_MAIN = "ds-scope glass-theme relative isolate flex flex-1 gap-4 p-3 sm:p-4";
