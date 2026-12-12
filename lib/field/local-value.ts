"use client";

import { useSyncExternalStore } from "react";

// O valoare ținută în localStorage, citită cu useSyncExternalStore.
// Pe server (și la primul render) întoarce `undefined`, adică „încă nu știm”.
export function createLocalValue<T>(key: string, parse: (raw: string | null) => T) {
  const listeners = new Set<() => void>();
  let memory: string | null = null;
  let cachedRaw: string | null | undefined;
  let cachedValue: T;

  function read(): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return memory;
    }
  }

  function getSnapshot(): T {
    const raw = read();
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedValue = parse(raw);
    }
    return cachedValue;
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    window.addEventListener("storage", listener);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", listener);
    };
  }

  function write(value: T | null) {
    const raw = value === null ? null : JSON.stringify(value);
    memory = raw;
    try {
      if (raw === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, raw);
    } catch {
      // fără localStorage valoarea rămâne doar în memorie
    }
    listeners.forEach((listener) => listener());
  }

  function useValue(): T | undefined {
    return useSyncExternalStore(subscribe, getSnapshot, () => undefined);
  }

  return { useValue, write, getSnapshot };
}
