"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useIncidents } from "@/lib/incident-store";
import { useAutoDispatch } from "@/lib/dispatch/use-auto-dispatch";
import { useAutoTriage } from "@/lib/field/auto-triage";
import { useDeliveryAcks, useNotifications } from "@/lib/field/notifications";
import { askOfflinePages } from "@/lib/field/offline-ready";
import { useFieldSession } from "@/lib/field/session";
import { useFieldSync } from "@/lib/field/sync";
import { MOBILE } from "@/lib/mobile";
import { BrandLogo } from "@/components/brand";
import { BottomNav } from "./bottom-nav";
import { EmergencyAlert } from "./emergency-alert";
import { SignIn } from "./sign-in";
import { HeaderStatus, StaleNotice } from "./sync-badge";
import { LoadingScreen } from "./ui/loading-screen";

function useServiceWorker() {
  useEffect(() => {
    // Doar în build-ul de producție: în dev, un service worker ar servi cod vechi din cache.
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js")
      .then(() => askOfflinePages("verifica"))
      // Prima instalare a putut fi întreruptă de o rețea slabă: descărcăm ce lipsește.
      .then((pages) => (pages && !pages.ready ? askOfflinePages("pregateste") : pages))
      .catch(() => {
        // fără service worker aplicația merge, doar nu se deschide offline de la zero
      });
  }, []);
}

/** Aplicația de iPhone: atingerea unei notificări deschide ecranul ei. */
function useNoticeTaps() {
  const router = useRouter();
  useEffect(() => {
    if (!MOBILE) return;
    let release: (() => void) | null = null;
    let left = false;
    void import("@/lib/native-ios")
      .then((ios) => ios.onNoticeTap((href) => router.push(href)))
      .then((stop) => {
        if (left) stop();
        else release = stop;
      })
      .catch(() => undefined);
    return () => {
      left = true;
      release?.();
    };
  }, [router]);
}

// Rulează doar cu sesiune activă: confirmări de livrare + analiza AI după sincronizare.
function SessionEffects() {
  const { isManager } = useFieldSession();
  const { myReportIds } = useFieldSync();
  useDeliveryAcks();
  useAutoTriage();
  // Dispecerat automat pentru incidente ridicate / critice: telefonul care a raportat pornește primul,
  // managerii preiau după 3 s, restul telefoanelor după 8 s (dacă nimeni n-a făcut-o încă).
  useAutoDispatch({ graceMs: isManager ? 3000 : 8000, preferredIds: myReportIds });
  return null;
}

function HeaderActions() {
  const { unreadCount } = useNotifications();
  const { isManager } = useFieldSession();
  return (
    <div className="flex items-center gap-2">
      {isManager && (
        <Link
          href="/field/manager"
          className="keep-words grid h-10 shrink-0 place-items-center rounded-xl border border-[rgb(155_107_255/0.45)] bg-[rgb(155_107_255/0.12)] px-3 text-[12px] font-extrabold uppercase tracking-wider text-[#d4c2ff] shadow-[0_0_18px_-8px_var(--violet)]"
        >
          AI
        </Link>
      )}
      <Link
        href="/field/notifications"
        aria-label={unreadCount ? `Notificări, ${unreadCount} necitite` : "Notificări"}
        className="relative grid size-10 place-items-center rounded-xl border border-white/10 bg-black/30"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M18 8a6 6 0 10-12 0c0 7-3 8-3 8h18s-3-1-3-8M13.7 20a2 2 0 01-3.4 0" />
        </svg>
        {unreadCount > 0 && <span className="bell-badge">{unreadCount > 9 ? "9+" : unreadCount}</span>}
      </Link>
    </div>
  );
}

export function FieldShell({ children }: { children: ReactNode }) {
  const { ready, session, team, title } = useFieldSession();
  const pathname = usePathname();
  const { error, live } = useIncidents();
  useServiceWorker();
  useNoticeTaps();

  if (!ready) return <LoadingScreen />;
  if (!session) return <SignIn />;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 px-3 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
        <div className="glass-float mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
          <Link href="/field" className="flex min-w-0 items-center gap-3" aria-label="Acasă">
            <BrandLogo className="h-5 w-auto shrink-0 drop-shadow-[0_0_10px_rgb(57_230_255/0.35)]" priority />
            <span className="min-w-0 leading-tight">
              {/* Starea conexiunii nu se taie niciodată; se scurtează numele echipei. */}
              <span className="flex min-w-0 items-baseline gap-1 text-[12px] font-bold uppercase tracking-[0.06em]">
                <span className="min-w-0 truncate">FOS · {team?.name ?? title}</span>
                <span className="shrink-0">
                  · <HeaderStatus />
                </span>
              </span>
              <span className="mt-0.5 block truncate text-[12px] text-muted">{team ? title : "Raportează incidente. Echipele sunt conectate."}</span>
            </span>
          </Link>
          <HeaderActions />
        </div>
        <StaleNotice />
        {error && (
          <p role="alert" className="mx-auto mt-2 max-w-md px-2 text-sm text-high">
            {error}
          </p>
        )}
        {!live && <p className="mx-auto mt-1 max-w-md px-2 text-xs text-muted">Date locale: centrul de comandă nu vede acest telefon.</p>}
      </header>
      <SessionEffects />
      <EmergencyAlert />
      <div key={pathname} className="page-enter mx-auto w-full max-w-md flex-1 px-4 pt-5 pb-[calc(7.5rem+env(safe-area-inset-bottom))]">
        {children}
      </div>
      <BottomNav />
    </div>
  );
}
