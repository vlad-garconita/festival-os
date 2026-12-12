import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { FieldSessionProvider } from "@/lib/field/session";
import { FieldSyncProvider } from "@/lib/field/sync";
import { FieldShell } from "./_components/field-shell";

export const metadata: Metadata = {
  title: "FESTIVAL OS · Teren",
  description: "Aplicația de teren: sarcinile echipei și raportarea incidentelor",
  appleWebApp: { capable: true, title: "FESTIVAL OS", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: "#0e1320",
  viewportFit: "cover",
};

export default function FieldLayout({ children }: { children: ReactNode }) {
  return (
    <FieldSessionProvider>
      <FieldSyncProvider>
        <FieldShell>{children}</FieldShell>
      </FieldSyncProvider>
    </FieldSessionProvider>
  );
}
