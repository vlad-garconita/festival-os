"use client";

import { MOBILE } from "@/lib/mobile";

// Discuția cu service worker-ul (public/sw.js): ține el paginile aplicației pe telefon.

export interface OfflinePages {
  ready: boolean;
  /** câte fișiere lipsesc de pe telefon */
  missing: number;
}

const ANSWER_MS = 60_000;
const WORKER_MS = 8_000;

function after<T>(ms: number, value: T) {
  return new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));
}

/** „verifica” se uită doar ce e pe telefon; „pregateste” descarcă paginile. `null` = telefonul nu poate păstra pagini. */
export async function askOfflinePages(question: "verifica" | "pregateste"): Promise<OfflinePages | null> {
  // În aplicația de iPhone paginile sunt chiar în aplicație.
  if (MOBILE) return { ready: true, missing: 0 };
  if (!("serviceWorker" in navigator)) return null;
  const registration = await Promise.race([navigator.serviceWorker.ready, after(WORKER_MS, null)]);
  const worker = registration?.active;
  if (!worker) return null;
  const { port1, port2 } = new MessageChannel();
  const answer = new Promise<OfflinePages>((resolve) => {
    port1.onmessage = (event: MessageEvent<OfflinePages>) => resolve(event.data);
  });
  worker.postMessage(question, [port2]);
  const result = await Promise.race([answer, after(ANSWER_MS, null)]);
  port1.close();
  return result;
}
