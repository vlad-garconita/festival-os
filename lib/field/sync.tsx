"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useIncidents } from "@/lib/incident-store";
import { createLocalValue } from "./local-value";
import { listPending, removePending, savePending, type PendingReport } from "./offline-queue";

export type SyncState = "online" | "offline" | "syncing" | "pending" | "error";

export interface ReportInput {
  description: string;
  zoneId: string;
  photoUrl: string | null;
  reportedBy: string;
}

export type SubmitResult = { id: string; delivered: boolean };

interface FieldSyncStore {
  online: boolean;
  networkOnline: boolean;
  simulatedOffline: boolean;
  setSimulatedOffline: (value: boolean) => void;
  state: SyncState;
  pending: PendingReport[];
  myReportIds: string[];
  submitReport: (input: ReportInput) => Promise<SubmitResult>;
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
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 6)
      : Math.random().toString(16).slice(2, 8);
  return `INC-T${random.toUpperCase()}`;
}

export function FieldSyncProvider({ children }: { children: ReactNode }) {
  const { report } = useIncidents();
  const networkOnline = useSyncExternalStore(subscribeNetwork, () => navigator.onLine, () => true);
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const [pending, setPending] = useState<PendingReport[]>([]);
  const [syncing, setSyncing] = useState(false);
  const myReportIds = myReportsValue.useValue() ?? [];
  const flushing = useRef(false);

  const online = networkOnline && !simulatedOffline;

  // Rapoartele rămase pe telefon dintr-o sesiune anterioară.
  useEffect(() => {
    listPending().then(setPending, () => setPending([]));
  }, []);

  const rememberReport = useCallback((id: string) => {
    const current = myReportsValue.getSnapshot();
    myReportsValue.write([id, ...current.filter((item) => item !== id)].slice(0, 50));
  }, []);

  // Trimiterea propriu-zisă. Acum ajunge în store-ul comun al aplicației;
  // cu Supabase devine un insert idempotent după id (vezi docs/FIELD_APP_INTEGRATION.md).
  const deliver = useCallback(
    async (item: PendingReport) => {
      report({
        id: item.id,
        description: item.description,
        zoneId: item.zoneId,
        photoUrl: item.photoUrl,
        reportedBy: item.reportedBy,
        reportedAt: item.reportedAt,
      });
    },
    [report],
  );

  const flush = useCallback(async () => {
    if (flushing.current) return;
    flushing.current = true;
    setSyncing(true);
    try {
      const queue = await listPending();
      for (const item of queue) {
        try {
          await deliver(item);
          await removePending(item.id);
        } catch (error) {
          await savePending({
            ...item,
            attempts: item.attempts + 1,
            lastError: error instanceof Error ? error.message : "Eroare necunoscută",
          });
        }
      }
      setPending(await listPending());
    } finally {
      flushing.current = false;
      setSyncing(false);
    }
  }, [deliver]);

  // Când revine conexiunea, coada pleacă automat.
  useEffect(() => {
    if (online) flush();
  }, [online, flush]);

  const submitReport = useCallback(
    async (input: ReportInput): Promise<SubmitResult> => {
      const item: PendingReport = {
        ...input,
        id: newReportId(),
        reportedAt: new Date().toISOString(),
        attempts: 0,
        lastError: null,
      };
      rememberReport(item.id);

      if (online) {
        try {
          await deliver(item);
          return { id: item.id, delivered: true };
        } catch {
          // dacă trimiterea eșuează, raportul nu se pierde: intră în coadă
        }
      }
      await savePending(item);
      setPending(await listPending());
      return { id: item.id, delivered: false };
    },
    [online, deliver, rememberReport],
  );

  const hasError = pending.some((item) => item.lastError);
  const state: SyncState = syncing
    ? "syncing"
    : hasError
      ? "error"
      : !online
        ? "offline"
        : pending.length > 0
          ? "pending"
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
        myReportIds,
        submitReport,
        retry: () => {
          if (online) void flush();
        },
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
