"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

// Citirea unui cip NFC din browser (Web NFC). Merge doar în Chrome pe Android, pe HTTPS.
// Pe iPhone și pe laptop nu există, iar ecranul oferă brățările demonstrative.

interface NfcReader extends EventTarget {
  scan(options: { signal: AbortSignal }): Promise<void>;
}
type NfcWindow = Window & { NDEFReader?: new () => NfcReader };

const ERRORS: Record<string, string> = {
  NotAllowedError: "Browserul nu are voie să folosească NFC. Permite NFC pentru acest site și încearcă din nou.",
  NotSupportedError: "Telefonul acesta nu are NFC.",
  NotReadableError: "NFC e oprit. Pornește-l din setările telefonului.",
};

const noChanges = () => () => undefined;

export function useNfc(onTag: (serial: string) => void) {
  const supported = useSyncExternalStore(noChanges, () => Boolean((window as NfcWindow).NDEFReader), () => false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);
  const handler = useRef(onTag);

  useEffect(() => {
    handler.current = onTag;
  });

  const stop = useCallback(() => {
    controller.current?.abort();
    controller.current = null;
    setScanning(false);
  }, []);

  const start = useCallback(async () => {
    const Reader = (window as NfcWindow).NDEFReader;
    if (!Reader) return;
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setError(null);
    setScanning(true);
    const reader = new Reader();
    reader.addEventListener(
      "reading",
      (event) => {
        const serial = (event as Event & { serialNumber?: string }).serialNumber;
        if (!serial) return setError("Cipul nu a trimis un număr de serie. Încearcă altă brățară.");
        stop();
        handler.current(serial.toUpperCase());
      },
      { signal: current.signal },
    );
    reader.addEventListener("readingerror", () => setError("Nu am putut citi cipul. Ține brățara lipită de spatele telefonului."), { signal: current.signal });
    try {
      await reader.scan({ signal: current.signal });
    } catch (cause) {
      if (current.signal.aborted) return;
      stop();
      setError(ERRORS[(cause as Error).name] ?? "Scanarea nu a pornit. Încearcă din nou.");
    }
  }, [stop]);

  useEffect(() => () => controller.current?.abort(), []);

  return { supported, scanning, error, start, stop };
}
