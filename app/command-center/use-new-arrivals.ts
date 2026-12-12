"use client";

import { useState } from "react";
import type { Incident } from "@/lib/types";

/** Cât timp rămâne evidențiat un incident sosit după deschiderea paginii. */
export const NEW_ARRIVAL_MS = 15_000;

interface Tracker {
  source: readonly Incident[];
  known: ReadonlySet<string>;
  firstSeen: ReadonlyMap<string, number>;
}

/**
 * Întoarce id-urile incidentelor apărute în listă după prima randare (ex. prin Realtime)
 * și văzute în ultimele `NEW_ARRIVAL_MS`. Incidentele existente la deschidere nu sunt
 * evidențiate, iar evidențierea dispare singură.
 */
export function useNewArrivals(incidents: readonly Incident[], now: number | null): ReadonlySet<string> {
  const [tracker, setTracker] = useState<Tracker>(() => ({
    source: incidents,
    known: new Set(incidents.map((incident) => incident.id)),
    firstSeen: new Map(),
  }));

  // Actualizare în timpul randării când lista se schimbă (tiparul React pentru „starea din randarea anterioară”).
  if (tracker.source !== incidents) {
    const added = incidents.filter((incident) => !tracker.known.has(incident.id));
    if (added.length === 0) {
      setTracker({ ...tracker, source: incidents });
    } else {
      const seenAt = now ?? 0;
      setTracker({
        source: incidents,
        known: new Set([...tracker.known, ...added.map((incident) => incident.id)]),
        firstSeen: new Map([...tracker.firstSeen, ...added.map((incident) => [incident.id, seenAt] as const)]),
      });
    }
  }

  const fresh = new Set<string>();
  if (now !== null) {
    for (const [id, seenAt] of tracker.firstSeen) {
      if (seenAt > 0 && now - seenAt < NEW_ARRIVAL_MS) fresh.add(id);
    }
  }
  return fresh;
}
