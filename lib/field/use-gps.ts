"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { gpsToMap, isOnMap, parseAnchor, type GpsAnchor } from "@/lib/geo";
import type { MapPosition } from "@/lib/types";
import { createLocalValue } from "./local-value";

// Coordonatele GPS rămân pe telefon. În raport pleacă doar punctul de pe hartă.

export interface GpsFix {
  lat: number;
  lon: number;
  /** raza în care se află sigur telefonul, în metri, după estimarea lui */
  accuracy: number;
}

const SHARED_ANCHOR = parseAnchor(process.env.NEXT_PUBLIC_FESTIVAL_GPS);

const anchorValue = createLocalValue<GpsAnchor | null>("festival-os.field.gps-anchor", (raw) => {
  try {
    const value = JSON.parse(raw ?? "null") as GpsAnchor | null;
    return value && [value.lat, value.lon, value.x, value.y, value.bearing].every(Number.isFinite) ? value : null;
  } catch {
    return null;
  }
});

const ERRORS: Record<number, string> = {
  1: "Locația e blocată. Permite accesul la locație din setările browserului.",
  2: "Telefonul nu își găsește poziția. Ieși sub cerul liber sau pune pinul cu mâna.",
  3: "GPS-ul nu a răspuns la timp. Încearcă din nou sau pune pinul cu mâna.",
};

/** `onFix` primește fiecare poziție care cade pe hartă. */
export function useGps(onFix?: (position: MapPosition, accuracy: number) => void) {
  const ownAnchor = anchorValue.useValue() ?? null;
  const anchor = ownAnchor ?? SHARED_ANCHOR;
  const [active, setActive] = useState(false);
  const [fix, setFix] = useState<GpsFix | null>(null);
  const [error, setError] = useState<string | null>(null);
  const watch = useRef<number | null>(null);
  const latest = useRef({ anchor, onFix });
  useEffect(() => {
    latest.current = { anchor, onFix };
  });

  const stop = useCallback(() => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
    setActive(false);
  }, []);

  useEffect(() => () => {
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
  }, []);

  function start() {
    if (watch.current !== null) return;
    setError(null);
    if (!("geolocation" in navigator)) {
      setError("Browserul acesta nu are GPS. Pune pinul cu mâna.");
      return;
    }
    setActive(true);
    watch.current = navigator.geolocation.watchPosition(
      ({ coords }) => {
        setError(null);
        setFix({ lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy });
        const { anchor, onFix } = latest.current;
        const point = anchor && gpsToMap(coords.latitude, coords.longitude, anchor);
        if (point && isOnMap(point)) onFix?.(point, coords.accuracy);
      },
      (problem) => {
        setError(ERRORS[problem.code] ?? ERRORS[2]);
        if (problem.code === 1) stop();
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
    );
  }

  const point = fix && anchor ? gpsToMap(fix.lat, fix.lon, anchor) : null;

  return {
    active,
    fix,
    error,
    start,
    stop,
    linked: anchor !== null,
    linkedByHand: ownAnchor !== null,
    /** poziția pe hartă, sau null dacă nu o știm ori e în afara hărții */
    position: point && isOnMap(point) ? point : null,
    outside: point !== null && !isOnMap(point),
    /** „Sunt aici”: leagă poziția GPS de acum de un punct de pe hartă */
    linkHere(here: MapPosition) {
      if (fix) anchorValue.write({ lat: fix.lat, lon: fix.lon, ...here, bearing: anchor?.bearing ?? 0 });
    },
    unlink: () => anchorValue.write(null),
  };
}
