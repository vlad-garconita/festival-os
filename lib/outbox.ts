import { useSyncExternalStore } from "react";

export interface IncidentReport {
  id: string;
  description: string;
  zoneId: string;
  reportedBy: string;
  reportedAt: string;
  photoUrl: string | null;
}

export interface OutboxReport extends IncidentReport {
  hasPhoto?: boolean;
}

const KEY = "festival-os:outbox";
const EMPTY: OutboxReport[] = [];
const listeners = new Set<() => void>();
let paused = false;

// „Simulează offline” din aplicația de teren: rapoartele rămân în coadă, ca fără internet.
export function isOutboxPaused() {
  return paused;
}

export function setOutboxPaused(value: boolean) {
  paused = value;
  // La reluare, IncidentProvider trimite imediat coada (ascultă evenimentul `online`).
  if (!value && typeof window !== "undefined") window.dispatchEvent(new Event("online"));
}
let cachedText: string | null = null;
let cachedReports = EMPTY;

export function readOutbox(): OutboxReport[] {
  const text = localStorage.getItem(KEY);
  if (text !== cachedText) {
    cachedText = text;
    try {
      cachedReports = text ? (JSON.parse(text) as OutboxReport[]) : EMPTY;
    } catch {
      cachedReports = EMPTY;
    }
  }
  return cachedReports;
}

function writeOutbox(reports: OutboxReport[]) {
  localStorage.setItem(KEY, JSON.stringify(reports));
  listeners.forEach((listener) => listener());
}

export function addToOutbox(report: OutboxReport) {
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
