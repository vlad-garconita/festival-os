import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import { OpsEventsProvider } from "@/lib/field/events";
import { IncidentProvider } from "@/lib/incident-store";
import "./globals.css";

const schibsted = localFont({
  src: "./fonts/schibsted-grotesk.woff2",
  variable: "--font-schibsted",
  weight: "400 900",
});
const bigShoulders = localFont({
  src: "./fonts/big-shoulders.woff2",
  variable: "--font-big-shoulders",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "FESTIVAL OS",
  description: "Coordonarea incidentelor și a echipelor la festivaluri",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ro" className={`${schibsted.variable} ${bigShoulders.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <OpsEventsProvider>
          <IncidentProvider>
            <AppHeader />
            {children}
          </IncidentProvider>
        </OpsEventsProvider>
      </body>
    </html>
  );
}
