"use client";

import { MOBILE, SITE } from "./mobile";

// Funcțiile telefonului, cu aceeași formă în browser și în aplicația de iPhone.
// Pluginurile Capacitor se încarcă doar în aplicație, ca site-ul să nu le descarce.

const plugins = () => import("./native-ios");

/** Vibrație: durată sau tipar [vibrează, pauză, ...] în ms. 0 = oprește. */
export function vibrate(pattern: number | number[]) {
  if (MOBILE) void plugins().then((ios) => ios.vibrate(pattern)).catch(() => undefined);
  else if ("vibrate" in navigator) navigator.vibrate(pattern);
}

/** Cerere JSON către rutele noastre de pe server. Aruncă eroare dacă nu vine JSON. */
export async function apiJson<T>(path: string, { body, timeoutMs = 15_000 }: { body?: unknown; timeoutMs?: number } = {}): Promise<T> {
  if (MOBILE) return (await plugins()).request<T>(`${SITE}${path}`, body, timeoutMs);
  const response = await fetch(path, {
    ...(body === undefined ? {} : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  return (await response.json()) as T;
}

export interface GpsReading {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export const gpsAvailable = () => MOBILE || "geolocation" in navigator;

/** Urmărește poziția. `code`: 1 = fără permisiune, 2 = fără poziție, 3 = prea lent. Întoarce funcția de oprire. */
export function watchGps(onFix: (reading: GpsReading) => void, onProblem: (code: number) => void): () => void {
  if (!MOBILE) {
    const id = navigator.geolocation.watchPosition(
      ({ coords }) => onFix(coords),
      (problem) => onProblem(problem.code),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }
  let stopped = false;
  let stop: (() => void) | null = null;
  void plugins()
    .then((ios) => ios.watchGps((reading) => !stopped && onFix(reading), (code) => !stopped && onProblem(code)))
    .then((release) => {
      if (stopped) release();
      else stop = release;
    })
    .catch(() => !stopped && onProblem(2));
  return () => {
    stopped = true;
    stop?.();
  };
}

export type NoticePermission = NotificationPermission | "unsupported";

export async function noticePermission(ask = false): Promise<NoticePermission> {
  if (MOBILE) return (await plugins()).noticePermission(ask);
  if (!("Notification" in window)) return "unsupported";
  return ask && Notification.permission === "default" ? Notification.requestPermission() : Notification.permission;
}
