"use client";

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";
import { newIncidentId, useIncidents } from "@/lib/incident-store";
import type { IncidentReport as OutboxEntry } from "@/lib/outbox";
import { DEPARTMENTS } from "@/lib/mock-data";
import { SEVERITY_LABEL } from "@/lib/labels";
import type { DepartmentId, MapPosition, Severity } from "@/lib/types";
import { useFieldSession } from "./session";
import { useOpsEvents } from "./events";
import { createLocalValue } from "./local-value";
import { validatePhoto } from "./photo";

// Stratul de teren peste store-ul comun (lib/incident-store.tsx).
// NU are coadă proprie: coada offline, poza în IndexedDB, upload-ul în Supabase Storage
// și insert-ul idempotent sunt toate în store-ul comun, scris pentru toată echipa.

export type SyncState = "online" | "offline" | "syncing" | "pending" | "error" | "local";

// Datele formularului de raportare (`raport` în reportIncident(raport, fisier)).
export interface IncidentReport {
  title: string;
  category: string | null;
  description: string;
  severity: Severity | null;
  departmentId: DepartmentId | null;
  zoneId: string;
  position: MapPosition | null;
}

export type ReportStage = "photo" | "sending";

// delivered = serverul a confirmat insert-ul. local = nu există server configurat (mod demo).
export type SubmitResult = { id: string; delivered: boolean; local: boolean; warning: string | null };

interface FieldSyncStore {
  online: boolean;
  networkOnline: boolean;
  simulatedOffline: boolean;
  setSimulatedOffline: (value: boolean) => void;
  state: SyncState;
  pending: OutboxEntry[];
  /** rapoarte și răspunsuri care n-au plecat încă */
  waiting: number;
  myReportIds: string[];
  reportIncident: (raport: IncidentReport, fisier: File | null, onStage?: (stage: ReportStage) => void) => Promise<SubmitResult>;
  retry: () => void;
}

const MAX_DESCRIPTION = 1000; // limita coloanei incidents.description
export const MIN_TITLE = 3; // baza de date cere cel puțin 3 caractere în descriere
const NO_DETAILS = "Fără detalii suplimentare.";

/** Referința afișată raportorului și echipelor: „FOS-” + începutul id-ului incidentului (unic, din înregistrarea reală). */
export function incidentRef(id: string) {
  return `FOS-${id.replace(/[^0-9a-f]/gi, "").slice(0, 6).toUpperCase()}`;
}

const myReportsValue = createLocalValue<string[]>("festival-os.field.my-reports", (raw) => {
  try {
    const parsed: unknown = JSON.parse(raw ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
});

function subscribeNetwork(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

// Incident nu are câmpuri separate pentru titlu, categorie, severitate estimată și departament sugerat,
// așa că intră în descriere, lizibil pentru AI și pentru manager.
// Formatul „titlu [Categorie]: descriere” e citit de Audit (app/audit/history-model.ts, reporterCategory): nu-l schimba.
// Descrierea e opțională în formular; fără ea rămâne formatul, cu un text neutru după „: ”.
export function composeDescription(raport: IncidentReport) {
  const head = `${raport.title.trim()}${raport.category ? ` [${raport.category}]` : ""}: ${raport.description.trim() || NO_DETAILS}`;
  const hints = [
    raport.severity ? `Severitate estimată de raportor: ${SEVERITY_LABEL[raport.severity].toLowerCase()}.` : null,
    raport.departmentId
      ? `Departament sugerat: ${DEPARTMENTS.find((item) => item.id === raport.departmentId)?.name ?? raport.departmentId}.`
      : null,
  ].filter(Boolean);
  const tail = hints.length ? ` ${hints.join(" ")}` : "";
  const room = MAX_DESCRIPTION - tail.length;
  return (head.length > room ? `${head.slice(0, room - 1)}…` : head) + tail;
}

const FieldSyncContext = createContext<FieldSyncStore | null>(null);

export function FieldSyncProvider({ children }: { children: ReactNode }) {
  const store = useIncidents();
  const { signature } = useFieldSession();
  const networkOnline = useSyncExternalStore(subscribeNetwork, () => navigator.onLine, () => true);
  const myReportIds = myReportsValue.useValue() ?? [];

  // store.online include deja simularea offline (store-ul pune pe pauză coada și realtime-ul).
  const { simulatedOffline, setSimulatedOffline } = store;
  const online = networkOnline && store.online;
  const pending = store.pendingReports;
  const { pendingWrites } = useOpsEvents();
  const waiting = pending.length + pendingWrites;

  // Nu lăsăm coada blocată dacă utilizatorul părăsește aplicația de teren cu simularea pornită.
  useEffect(() => () => setSimulatedOffline(false), []); // eslint-disable-line react-hooks/exhaustive-deps

  const rememberReport = useCallback((id: string) => {
    const current = myReportsValue.getSnapshot();
    myReportsValue.write([id, ...current.filter((item) => item !== id)].slice(0, 100));
  }, []);

  // Punctul unic de raportare din teren: reportIncident(raport, fisier).
  // `fisier` e obiectul File real ales de utilizator; îl primește neschimbat store-ul comun,
  // care îl micșorează, îl ține în IndexedDB până la trimitere și îl urcă în Supabase Storage.
  const reportIncident = useCallback(
    async (raport: IncidentReport, fisier: File | null, onStage?: (stage: ReportStage) => void): Promise<SubmitResult> => {
      if (raport.title.trim().length < MIN_TITLE) throw new Error("Scrie un titlu de cel puțin 3 caractere.");
      if (fisier) {
        const problem = validatePhoto(fisier);
        if (problem) throw new Error(problem);
      }

      const id = newIncidentId();
      rememberReport(id);
      onStage?.(fisier ? "photo" : "sending");
      const result = await store.reportIncident(
        {
          id,
          description: composeDescription(raport),
          zoneId: raport.zoneId,
          position: raport.position,
          reportedBy: signature.slice(0, 80),
          reportedAt: new Date().toISOString(),
          photoUrl: null,
        },
        fisier,
      );
      if (result === "respins") throw new Error("Serverul a respins raportul. Verifică descrierea și încearcă din nou.");
      return { id, delivered: result === "trimis" && store.live, local: !store.live, warning: null };
    },
    [store, signature, rememberReport],
  );

  const state: SyncState = !store.live
    ? "local"
    : store.error
      ? "error"
      : !online
        ? "offline"
        : waiting > 0 || !store.fresh
          ? "syncing"
          : "online";

  return (
    <FieldSyncContext.Provider
      value={{
        online,
        networkOnline,
        simulatedOffline,
        setSimulatedOffline,
        state,
        pending,
        waiting,
        myReportIds,
        reportIncident,
        // Store-ul reîncearcă singur la 5 s; sync() încearcă acum.
        retry: store.sync,
      }}
    >
      {children}
    </FieldSyncContext.Provider>
  );
}

export function useFieldSync() {
  const store = useContext(FieldSyncContext);
  if (!store) throw new Error("useFieldSync trebuie folosit în interiorul FieldSyncProvider");
  return store;
}
