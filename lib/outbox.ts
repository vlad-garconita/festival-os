import { useSyncExternalStore } from "react";

export interface IncidentReport {
  id: string;
  description: string;
  zoneId: string;
  reportedBy: string;
  reportedAt: string;
  photoUrl: string | null;
}

const KEY = "festival-os:outbox";
const EMPTY: IncidentReport[] = [];
const listeners = new Set<() => void>();
let cachedText: string | null = null;
let cachedReports = EMPTY;

export function readOutbox(): IncidentReport[] {
  const text = localStorage.getItem(KEY);
  if (text !== cachedText) {
    cachedText = text;
    try {
      cachedReports = text ? (JSON.parse(text) as IncidentReport[]) : EMPTY;
    } catch {
      cachedReports = EMPTY;
    }
  }
  return cachedReports;
}

function writeOutbox(reports: IncidentReport[]) {
  localStorage.setItem(KEY, JSON.stringify(reports));
  listeners.forEach((listener) => listener());
}

export function addToOutbox(report: IncidentReport) {
  const reports = readOutbox();
  if (reports.some((item) => item.id === report.id)) return;
  writeOutbox([...reports, report]);
}

export function removeFromOutbox(id: string) {
  writeOutbox(readOutbox().filter((report) => report.id !== id));
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function useOutbox() {
  return useSyncExternalStore(subscribe, readOutbox, () => EMPTY);
}
