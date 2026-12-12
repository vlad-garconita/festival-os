"use client";

import { useSyncExternalStore } from "react";

/**
 * Ora curentă, actualizată periodic, partajată de toate componentele Centrului de comandă.
 * Pe server și la hidratare întoarce `null`, ca textul („acum 4 min”) să nu difere între
 * server și browser; după hidratare primește ora reală.
 */
const TICK_MS = 5_000;

let current = 0;
let timer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    current = Date.now();
    timer = setInterval(() => {
      current = Date.now();
      listeners.forEach((notify) => notify());
    }, TICK_MS);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

function getSnapshot() {
  if (current === 0) current = Date.now();
  return current;
}

function getServerSnapshot() {
  return null;
}

export function useNow(): number | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
