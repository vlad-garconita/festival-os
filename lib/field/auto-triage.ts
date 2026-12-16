"use client";

import { useEffect, useRef } from "react";
import { useIncidents } from "@/lib/incident-store";
import { useAIActions } from "./ai-actions";
import { useFieldSync } from "./sync";

// Analiza AI pornește DUPĂ ce raportul a ajuns în baza de date (nu cât timp e doar pe telefon).
// Telefonul care a raportat cere o singură dată analiza pentru fiecare raport al lui încă neanalizat.
// Dacă și centrul de comandă o cere, actualizarea condiționată (status = 'raportat') previne dublarea.
export function useAutoTriage() {
  const { incidents, live, fresh } = useIncidents();
  const { myReportIds, online } = useFieldSync();
  const { runInitialTriage } = useAIActions();
  const attempted = useRef(new Set<string>());

  useEffect(() => {
    if (!online || !fresh) return;
    const waiting = incidents.filter(
      (incident) => incident.status === "raportat" && myReportIds.includes(incident.id) && !attempted.current.has(incident.id),
    );
    for (const incident of waiting) {
      attempted.current.add(incident.id);
      void runInitialTriage(incident);
    }
  }, [fresh, incidents, live, myReportIds, online, runInitialTriage]);
}
