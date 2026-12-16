import { idbStore } from "./idb";
import { formatTime } from "./labels";
import type { Incident } from "./types";

// Ultimele date primite, păstrate pe dispozitiv ca să se vadă și după redeschiderea fără internet.
// Copia e doar pentru afișare: nimic nu se trimite pe server din ea.

export interface LocalCopy<T> {
  savedAt: string;
  items: T[];
}

const KEPT_RESOLVED = 100;
const KEPT_EVENTS = 3000;
const withStore = idbStore("festival-os-copie", "liste");

/** Fără copie sau fără IndexedDB (navigare privată) aplicația merge ca înainte. */
export async function readCopy<T>(key: string): Promise<LocalCopy<T> | null> {
  const copy = await withStore<LocalCopy<T> | undefined>("readonly", (store) => store.get(key)).catch(() => undefined);
  return copy && Array.isArray(copy.items) ? copy : null;
}

export async function writeCopy<T>(key: string, copy: LocalCopy<T>) {
  await withStore("readwrite", (store) => store.put(copy, key)).catch(() => undefined);
}

/** Toate incidentele deschise și ultimele rezolvate. Lista vine deja ordonată, cele noi primele. */
export function incidentsToKeep(incidents: readonly Incident[]) {
  let resolved = 0;
  return incidents.filter((incident) => incident.status !== "rezolvat" || (resolved += 1) <= KEPT_RESOLVED);
}

export function eventsToKeep<T>(events: readonly T[]) {
  return events.slice(-KEPT_EVENTS);
}

const DAY = new Intl.DateTimeFormat("ro-RO", { day: "numeric", month: "short", timeZone: "Europe/Bucharest" });

/** „Date de la 14:32”; cu ziua în față dacă nu sunt de azi. */
export function dataAge(savedAt: string | null, now: number) {
  if (!savedAt) return "Nu avem date salvate";
  const day = DAY.format(new Date(savedAt));
  return `Date de la ${day === DAY.format(new Date(now)) ? "" : `${day}, `}${formatTime(savedAt)}`;
}
