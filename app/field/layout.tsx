import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { OpsEventsProvider } from "@/lib/field/events";
import { FieldSessionProvider } from "@/lib/field/session";
import { FieldSyncProvider } from "@/lib/field/sync";
import { FieldShell } from "./_components/field-shell";
import { ToastProvider } from "./_components/ui/toast";
import "./field.css";

export const metadata: Metadata = {
  title: "FESTIVAL OS · Teren",
  description: "Aplicația de teren: sarcinile echipei și raportarea incidentelor",
  appleWebApp: { capable: true, title: "FESTIVAL OS", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#04060d",
  viewportFit: "cover",
};

export default function FieldLayout({ children }: { children: ReactNode }) {
  return (
    <div className="field-app">
      <div className="field-bg" aria-hidden>
        <div className="field-bg__orb field-bg__orb--cyan" />
        <div className="field-bg__orb field-bg__orb--violet" />
        <div className="field-bg__orb field-bg__orb--blue" />
        <div className="field-bg__grid" />
        <div className="field-bg__noise" />
      </div>
      <FieldSessionProvider>
        <FieldSyncProvider>
          <OpsEventsProvider>
            <ToastProvider>
              <FieldShell>{children}</FieldShell>
            </ToastProvider>
          </OpsEventsProvider>
        </FieldSyncProvider>
      </FieldSessionProvider>
    </div>
  );
}
