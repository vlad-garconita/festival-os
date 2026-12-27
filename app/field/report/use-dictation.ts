"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { releaseMicrophone, takeMicrophone } from "@/lib/audio-session";

// Dictare prin Web Speech API (Chrome pe Android, Safari pe iOS 14.5+). Butonul apare DOAR dacă browserul o are;
// recunoașterea vocală a browserului are nevoie de internet, așa că offline butonul e dezactivat.

interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const noop = () => () => {};

const ERRORS: Record<string, string> = {
  "not-allowed": "Permite accesul la microfon din setările browserului.",
  "service-not-allowed": "Dictarea nu e permisă în acest browser.",
  network: "Dictarea are nevoie de internet.",
  "no-speech": "N-am auzit nimic. Încearcă din nou, mai aproape de telefon.",
  "audio-capture": "Nu găsesc microfonul.",
};

export function useDictation(onText: (text: string) => void) {
  const supported = useSyncExternalStore(noop, () => recognitionCtor() !== null, () => false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  }, [onText]);

  const stop = useCallback(() => recognition.current?.stop(), []);

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor || recognition.current) return;
    const instance = new Ctor();
    instance.lang = "ro-RO";
    instance.continuous = true;
    instance.interimResults = false;
    instance.onresult = (event) => {
      for (let index = event.resultIndex; index < event.results.length; index++) {
        const result = event.results[index];
        if (result.isFinal) onTextRef.current(result[0].transcript.trim());
      }
    };
    instance.onerror = (event) => {
      if (event.error !== "aborted") setError(ERRORS[event.error] ?? "Dictarea s-a oprit. Scrie textul de mână.");
    };
    instance.onend = () => {
      recognition.current = null;
      releaseMicrophone("dictare");
      setListening(false);
    };
    setError(null);
    takeMicrophone("dictare");
    try {
      instance.start();
      recognition.current = instance;
      setListening(true);
    } catch {
      releaseMicrophone("dictare");
      setError("Dictarea nu a pornit. Scrie textul de mână.");
    }
  }, []);

  useEffect(() => () => recognition.current?.abort(), []);

  return { supported, listening, error, start, stop };
}
