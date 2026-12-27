"use client";

import { MOBILE } from "@/lib/mobile";
import { vibrate as buzzPhone } from "@/lib/native";
import type { Severity } from "@/lib/types";

// Alerte de urgență pe telefon: sunet + vibrație, mai puternice cu cât incidentul e mai grav.
//
// Sunetele sunt SINTETIZATE local (generate ca WAV în memorie): fără fișiere externe, fără sirene
// protejate de drepturi de autor, merg și offline. Fiecare nivel are alt tipar.
//
// De ce un singur element <audio> persistent: browserele (mai ales iOS) permit sunet doar după o
// atingere a ecranului. Elementul e „deblocat” o dată, la prima atingere, și după aceea poate reda
// alarma oricând, fără altă atingere, inclusiv când alerta vine din rețea.
//
// Limite reale (nu le putem ocoli dintr-o aplicație web):
// - volumul hardware NU poate fi ridicat din browser; semnalul e generat la nivel maxim pentru „critic”;
// - modul silențios / Nu deranja / restricțiile sistemului au prioritate;
// - pe iPhone, vibrația merge doar în aplicația instalată (lib/native.ts), nu în Safari, iar cu ecranul blocat aplicația nu poate reda sunet
//   (alerta sună din nou când revii în aplicație, până o confirmi).

export interface AlertLevel {
  label: string;
  gain: number; // 0..1
  wave: "square" | "sawtooth" | "triangle";
  // Tonuri: [frecvență Hz, durată ms]; 0 Hz = pauză.
  pattern: [number, number][];
  repeat: number; // de câte ori se repetă tiparul (până la confirmare)
  gapMs: number;
  vibration: number[];
}

export const ALERT_LEVELS: Record<Severity, AlertLevel> = {
  critica: {
    label: "Critic",
    gain: 1,
    wave: "square",
    pattern: [
      [1480, 140], [988, 140], [1480, 140], [988, 140], [1480, 140], [988, 140], [0, 120], [1760, 380],
    ],
    repeat: 8,
    gapMs: 700,
    vibration: [600, 120, 600, 120, 600, 120, 1000, 250, 600, 120, 600],
  },
  ridicata: {
    label: "Ridicat",
    gain: 0.78,
    wave: "sawtooth",
    pattern: [[1175, 160], [0, 90], [1175, 160], [0, 90], [1175, 160], [0, 90], [1397, 300]],
    repeat: 5,
    gapMs: 1100,
    vibration: [400, 150, 400, 150, 400, 150, 600],
  },
  medie: {
    label: "Mediu",
    gain: 0.55,
    wave: "triangle",
    pattern: [[880, 220], [0, 80], [1109, 320]],
    repeat: 2,
    gapMs: 1500,
    vibration: [250, 150, 250],
  },
  scazuta: {
    label: "Scăzut",
    gain: 0.4,
    wave: "triangle",
    pattern: [[784, 180], [0, 60], [988, 260]],
    repeat: 1,
    gapMs: 0,
    vibration: [200],
  },
};

const SAMPLE_RATE = 22050;
const urls = new Map<Severity | "silent", string>();
let element: HTMLAudioElement | null = null;
let unlocked = false;
let vibrationTimer: ReturnType<typeof setTimeout> | null = null;

function sample(wave: AlertLevel["wave"], phase: number) {
  const x = phase - Math.floor(phase); // 0..1
  if (wave === "square") return x < 0.5 ? 1 : -1;
  if (wave === "sawtooth") return 2 * x - 1;
  return 1 - 4 * Math.abs(x - 0.5); // triunghi
}

// Construiește WAV-ul (PCM 16 biți, mono) pentru tot tiparul unui nivel, cu toate repetările.
function renderWav(level: AlertLevel | null): Blob {
  const segments: { frequency: number; samples: number }[] = [];
  if (level) {
    for (let cycle = 0; cycle < level.repeat; cycle++) {
      for (const [frequency, ms] of level.pattern) segments.push({ frequency, samples: Math.round((ms / 1000) * SAMPLE_RATE) });
      if (level.gapMs > 0 && cycle < level.repeat - 1) segments.push({ frequency: 0, samples: Math.round((level.gapMs / 1000) * SAMPLE_RATE) });
    }
  } else {
    segments.push({ frequency: 0, samples: Math.round(0.05 * SAMPLE_RATE) });
  }
  const total = segments.reduce((sum, item) => sum + item.samples, 0);
  const buffer = new ArrayBuffer(44 + total * 2);
  const view = new DataView(buffer);
  const write = (offset: number, text: string) => [...text].forEach((char, i) => view.setUint8(offset + i, char.charCodeAt(0)));
  write(0, "RIFF");
  view.setUint32(4, 36 + total * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, SAMPLE_RATE, true);
  view.setUint32(28, SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, total * 2, true);

  let offset = 44;
  const fade = Math.round(0.008 * SAMPLE_RATE); // fără pocnituri la capetele tonurilor
  for (const { frequency, samples } of segments) {
    for (let i = 0; i < samples; i++) {
      let value = 0;
      if (level && frequency > 0) {
        const envelope = Math.min(1, i / fade, (samples - i) / fade);
        value = sample(level.wave, (frequency * i) / SAMPLE_RATE) * level.gain * 0.98 * envelope;
      }
      view.setInt16(offset, Math.max(-1, Math.min(1, value)) * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([buffer], { type: "audio/wav" });
}

function urlFor(key: Severity | "silent") {
  let url = urls.get(key);
  if (!url) {
    url = URL.createObjectURL(renderWav(key === "silent" ? null : ALERT_LEVELS[key]));
    urls.set(key, url);
  }
  return url;
}

function audio() {
  if (typeof window === "undefined") return null;
  if (!element) {
    element = new Audio();
    element.preload = "auto";
    element.setAttribute("playsinline", "");
  }
  return element;
}

// iOS 17+ (Safari 16.4+): sesiunea „playback” face ca sunetul să se audă și cu butonul de silențios.
function preferPlaybackSession() {
  const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
  if (session) {
    try {
      session.type = "playback";
    } catch {
      // nesuportat: rămâne comportamentul implicit
    }
  }
}

// Se apelează la o atingere a ecranului: deblochează elementul audio (regula de autoplay a browserelor).
export async function unlockAlerts() {
  preferPlaybackSession();
  const el = audio();
  if (!el) return false;
  if (unlocked) return true;
  try {
    el.src = urlFor("silent");
    el.volume = 1;
    await el.play();
    el.pause();
    unlocked = true;
  } catch {
    unlocked = false;
  }
  return unlocked;
}

export function alertsReady() {
  return unlocked;
}

// Browserul ignoră vibrația până la prima atingere a paginii (și o raportează ca eroare în consolă),
// așa că nici nu o cerem înainte. După prima atingere merge normal.
export const vibrationSupported = () =>
  MOBILE ||
  (typeof navigator !== "undefined" &&
    "vibrate" in navigator &&
    (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive !== false);

export function stopAlert() {
  if (element) {
    element.pause();
    element.currentTime = 0;
  }
  if (vibrationTimer) clearTimeout(vibrationTimer);
  vibrationTimer = null;
  if (vibrationSupported()) buzzPhone(0);
}

// Redă alarma. Întoarce `true` dacă sunetul a pornit (altfel browserul cere întâi o atingere).
export async function playAlert(severity: Severity, { vibrate = true }: { vibrate?: boolean } = {}) {
  stopAlert();
  const level = ALERT_LEVELS[severity];

  if (vibrate && vibrationSupported()) {
    const cycle = level.vibration.reduce((a, b) => a + b, 0) + Math.max(level.gapMs, 200);
    let count = 0;
    const buzz = () => {
      buzzPhone(level.vibration);
      count += 1;
      if (count < level.repeat) vibrationTimer = setTimeout(buzz, cycle);
    };
    buzz();
  }

  const el = audio();
  if (!el) return false;
  preferPlaybackSession();
  try {
    el.src = urlFor(severity);
    el.currentTime = 0;
    el.volume = 1;
    await el.play();
    unlocked = true;
    return true;
  } catch {
    unlocked = false;
    return false;
  }
}

// Notificare de sistem când aplicația e în fundal (doar dacă utilizatorul a permis notificările
// și service worker-ul e înregistrat, adică în build-ul de producție / PWA instalat).
export async function systemNotify(severity: Severity, title: string, body: string, tag: string, href?: string) {
  if (MOBILE) return (await import("@/lib/native-ios")).notify(title, body, tag, href).catch(() => false);
  if (typeof window === "undefined" || !("Notification" in window) || Notification.permission !== "granted") return false;
  const registration = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  if (!registration) return false;
  const urgent = severity === "critica" || severity === "ridicata";
  await registration.showNotification(title, {
    body,
    tag,
    requireInteraction: urgent,
    silent: false,
    icon: "/brand/fos-icon-192.png",
    badge: "/brand/fos-icon-96.png",
    // `vibrate` e citit doar pe Android; TypeScript nu îl are în tipurile standard.
    ...({ vibrate: ALERT_LEVELS[severity].vibration, renotify: true, ...(href && { data: { href } }) } as Record<string, unknown>),
  });
  return true;
}
