import type { Metadata } from "next";
import { Big_Shoulders, Schibsted_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import { AppHeader } from "@/components/app-header";
import { IncidentProvider } from "@/modules/data/incident-store";
import "./globals.css";

const schibsted = Schibsted_Grotesk({ variable: "--font-schibsted", subsets: ["latin", "latin-ext"] });
const bigShoulders = Big_Shoulders({ variable: "--font-big-shoulders", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: "FESTIVAL OS",
  description: "Coordonarea incidentelor și a echipelor la festivaluri",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ro" className={`${schibsted.variable} ${bigShoulders.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <IncidentProvider>
          <AppHeader />
          {children}
        </IncidentProvider>
      </body>
    </html>
  );
}
