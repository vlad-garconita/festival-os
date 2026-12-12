"use client";

import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import { useIncidents } from "@/lib/incident-store";
import { useFieldSession } from "@/lib/field/session";
import { BottomNav } from "./bottom-nav";
import { SignIn } from "./sign-in";
import { SyncBadge } from "./sync-badge";

function useServiceWorker() {
  useEffect(() => {
    // Doar în build-ul de producție: în dev, un service worker ar servi cod vechi din cache.
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {
      // fără service worker aplicația merge, doar nu se deschide offline de la zero
    });
  }, []);
}

export function FieldShell({ children }: { children: ReactNode }) {
  const { ready, session, team } = useFieldSession();
  const { error, live } = useIncidents();
  useServiceWorker();

  if (!ready) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <p className="animate-pulse font-sign text-3xl font-bold">FESTIVAL OS</p>
      </div>
    );
  }

  if (!session) return <SignIn />;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-20 border-b border-line bg-night/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex max-w-md items-center justify-between gap-3 px-5 py-3">
          <Link href="/field" className="leading-tight">
            <span className="block font-sign text-xl font-extrabold">FESTIVAL OS</span>
            <span className="block text-xs text-muted">{team?.name}</span>
          </Link>
          <SyncBadge />
        </div>
        {error && (
          <p role="alert" className="mx-auto max-w-md px-5 pb-3 text-sm text-high">
            {error}
          </p>
        )}
        {!live && <p className="mx-auto max-w-md px-5 pb-3 text-xs text-muted">Date locale: centrul de comandă nu vede acest telefon.</p>}
      </header>
      <div className="mx-auto w-full max-w-md flex-1 px-5 pt-5 pb-[calc(6rem+env(safe-area-inset-bottom))]">
        {children}
      </div>
      <BottomNav />
    </div>
  );
}
