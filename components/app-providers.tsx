"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { OpsEventsProvider } from "@/lib/field/events";
import { IncidentProvider } from "@/lib/incident-store";
import { isPublicPage } from "@/lib/public-pages";
import { AppHeader } from "./app-header";

/** Datele live și antetul, doar pentru aplicație. O pagină publică nu se conectează la baza de date. */
export function AppProviders({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (isPublicPage(pathname)) return children;

  return (
    <OpsEventsProvider>
      <IncidentProvider>
        <AppHeader />
        {children}
      </IncidentProvider>
    </OpsEventsProvider>
  );
}
