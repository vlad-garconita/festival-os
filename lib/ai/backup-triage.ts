"use client";

import { useEffect, useRef } from "react";
import { requestAnalysis } from "@/lib/field/ai-actions";
import { useIncidents } from "@/lib/incident-store";
import { toTriage } from "./triage";

const WAIT_FOR_PHONE_MS = 30_000;
const RETRY_MS = 60_000;
const MAX_ATTEMPTS = 3;
const CHECK_MS = 5_000;

// Telefonul care raportează cere primul analiza. Dacă a fost închis sau a rămas fără net,
// centrul de comandă o cere în locul lui, ca raportul să nu rămână la „Se analizează”.
export function useBackupTriage() {
  const store = useIncidents();
  const latest = useRef(store);
  const jobs = useRef(new Map<string, { next: number; attempts: number; running: boolean }>());

  useEffect(() => {
    latest.current = store;
  }, [store]);

  useEffect(() => {
    async function analyze(id: string, job: { next: number; attempts: number; running: boolean }) {
      job.running = true;
      job.attempts += 1;
      const { live, incidents } = latest.current;
      const result = await requestAnalysis({
        mode: "INITIAL_TRIAGE",
        incident_id: id,
        ...(live ? {} : { incidents }),
      });
      const waiting = latest.current.incidents.some((item) => item.id === id && item.status === "raportat");
      if (result.ok && waiting) await latest.current.saveTriage(id, toTriage(result.analysis));
      job.running = false;
      job.next = Date.now() + RETRY_MS;
    }

    const timer = setInterval(() => {
      const { incidents, online, fresh } = latest.current;
      if (!online || !fresh) return;
      for (const incident of incidents) {
        if (incident.status !== "raportat") continue;
        const job = jobs.current.get(incident.id);
        if (!job) {
          jobs.current.set(incident.id, { next: Date.now() + WAIT_FOR_PHONE_MS, attempts: 0, running: false });
        } else if (!job.running && job.attempts < MAX_ATTEMPTS && Date.now() >= job.next) {
          void analyze(incident.id, job);
        }
      }
    }, CHECK_MS);
    return () => clearInterval(timer);
  }, []);
}
