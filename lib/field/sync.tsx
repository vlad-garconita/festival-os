"use client";

import { createContext, useCallback, useContext, useSyncExternalStore, type ReactNode } from "react";
import { newIncidentId, useIncidents, type IncidentReport } from "@/lib/incident-store";
import { createLocalValue } from "./local-value";

export type SyncState = "online" | "offline" | "syncing";

export interface ReportInput {
  description: string;
  zoneId: string;
  photo: File | null;
  reportedBy: string;
}

export type SubmitResult = { id: string; delivered: boolean };

interface FieldSyncStore {
  online: boolean;
  networkOnline: boolean;
  simulatedOffline: boolean;
  setSimulatedOffline: (value: boolean) => void;
  state: SyncState;
  pending: IncidentReport[];
  myReportIds: string[];
  submitReport: (input: ReportInput) => Promise<SubmitResult | null>;
  retry: () => void;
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

const FieldSyncContext = createContext<FieldSyncStore | null>(null);

function newReportId() {
  return `INC-${newIncidentId().slice(0, 12).toUpperCase()}`;
}

function rememberReport(id: string) {
  const current = myReportsValue.getSnapshot() ?? [];
  myReportsValue.write([id, ...current.filter((item) => item !== id)].slice(0, 50));
}

export function FieldSyncProvider({ children }: { children: ReactNode }) {
  const store = useIncidents();
  const { reportIncident, pendingReports: pending, simulatedOffline, setSimulatedOffline, sync } = store;
  const networkOnline = useSyncExternalStore(subscribeNetwork, () => navigator.onLine, () => true);
  const myReportIds = myReportsValue.useValue() ?? [];
  const online = networkOnline && store.online;
  const state: SyncState = !online ? "offline" : pending.length > 0 ? "syncing" : "online";

  const submitReport = useCallback(
    async ({ photo, ...input }: ReportInput): Promise<SubmitResult | null> => {
      const id = newReportId();
      const result = await reportIncident(
        { ...input, id, reportedAt: new Date().toISOString(), photoUrl: null },
        photo,
      );
      if (result === "respins") return null;
      rememberReport(id);
      return { id, delivered: result === "trimis" };
    },
    [reportIncident],
  );

  return (
    <FieldSyncContext.Provider
      value={{
        online,
        networkOnline,
        simulatedOffline,
        setSimulatedOffline,
        state,
        pending,
        myReportIds,
        submitReport,
        retry: sync,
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
