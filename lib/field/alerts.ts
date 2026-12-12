"use client";

import type { Severity } from "@/lib/types";

// Alerte de urgență pe telefon: sunet + vibrație, mai puternice cu cât incidentul e mai grav.
//
// Sunetele sunt SINTETIZATE local (Web Audio API): fără fișiere externe, fără sirene protejate de
// drepturi de autor, merg și offline. Fiecare nivel are alt tipar, ca să recunoști gravitatea după ureche.
//
// Limite reale (nu le putem ocoli dintr-o aplicație web):
// - volumul hardware al telefonului NU poate fi ridicat din browser; „maxim” = semnal la nivel maxim
//   în aplicație, trecut printr-un compresor ca să sune cât mai tare la volumul ales de utilizator;
// - modul silențios / Nu deranja / restricțiile sistemului au prioritate;
// - browserul cere o atingere a ecranului înainte de primul sunet (autoplay): de aceea `unlockAlerts()`;
// - pe iPhone, vibrația din web NU e suportată, iar în fundal aplicația nu poate reda sunet.

export interface AlertLevel {
  label: string;
  gain: number; // 0..1, înainte de compresor
  wave: OscillatorType;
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
    // două tonuri alternante rapide, foarte distincte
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

let context: AudioContext | null = null;
let output: AudioNode | null = null;
let playing: { stop: () => void } | null = null;

function ensureContext() {
  if (typeof window === "undefined") return null;
  if (!context) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -24;
    compressor.knee.value = 6;
    compressor.ratio.value = 12;
    compressor.attack.value = 0.002;
    compressor.release.value = 0.15;
    const master = context.createGain();
    master.gain.value = 1;
    compressor.connect(master).connect(context.destination);
    output = compressor;
  }
  return context;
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

// Se apelează la prima atingere a ecranului: deblochează sunetul (regula de autoplay a browserelor).
export async function unlockAlerts() {
  preferPlaybackSession();
  const ctx = ensureContext();
  if (!ctx) return false;
  if (ctx.state !== "running") await ctx.resume().catch(() => undefined);
  // un sunet mut, ca iOS să considere audio-ul pornit de utilizator
  const silent = ctx.createBufferSource();
  silent.buffer = ctx.createBuffer(1, 1, 22050);
  silent.connect(ctx.destination);
  silent.start();
  return ctx.state === "running";
}

export function alertsReady() {
  return context?.state === "running";
}

export const vibrationSupported = () => typeof navigator !== "undefined" && "vibrate" in navigator;

export function stopAlert() {
  playing?.stop();
  playing = null;
  if (vibrationSupported()) navigator.vibrate(0);
}

export function playAlert(severity: Severity, { vibrate = true }: { vibrate?: boolean } = {}) {
  stopAlert();
  const level = ALERT_LEVELS[severity];
  const ctx = ensureContext();
  let stopped = false;
  const timers: ReturnType<typeof setTimeout>[] = [];
  const nodes: OscillatorNode[] = [];

  const cycleMs = level.pattern.reduce((sum, [, ms]) => sum + ms, 0) + level.gapMs;

  function scheduleCycle(index: number) {
    if (stopped || index >= level.repeat) return;
    if (ctx && output && ctx.state === "running") {
      let t = ctx.currentTime + 0.02;
      for (const [frequency, ms] of level.pattern) {
        const duration = ms / 1000;
        if (frequency > 0) {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = level.wave;
          osc.frequency.setValueAtTime(frequency, t);
          gain.gain.setValueAtTime(0, t);
          gain.gain.linearRampToValueAtTime(level.gain, t + 0.01);
          gain.gain.setValueAtTime(level.gain, t + duration - 0.02);
          gain.gain.linearRampToValueAtTime(0, t + duration);
          osc.connect(gain).connect(output);
          osc.start(t);
          osc.stop(t + duration + 0.01);
          nodes.push(osc);
        }
        t += duration;
      }
    }
    if (vibrate && vibrationSupported()) navigator.vibrate(level.vibration);
    timers.push(setTimeout(() => scheduleCycle(index + 1), Math.max(cycleMs, level.vibration.reduce((a, b) => a + b, 0) + 200)));
  }

  scheduleCycle(0);
  playing = {
    stop: () => {
      stopped = true;
      timers.forEach(clearTimeout);
      for (const node of nodes) {
        try {
          node.stop();
        } catch {
          // deja oprit
        }
      }
    },
  };
  return playing;
}

// Notificare de sistem când aplicația e în fundal (doar dacă utilizatorul a permis notificările
// și service worker-ul e înregistrat, adică în build-ul de producție / PWA instalat).
export async function systemNotify(severity: Severity, title: string, body: string, tag: string) {
  if (typeof window === "undefined" || !("Notification" in window) || Notification.permission !== "granted") return false;
  const registration = await navigator.serviceWorker?.getRegistration().catch(() => undefined);
  if (!registration) return false;
  const urgent = severity === "critica" || severity === "ridicata";
  await registration.showNotification(title, {
    body,
    tag,
    requireInteraction: urgent,
    silent: false,
    icon: "/icons/icon.svg",
    badge: "/icons/icon.svg",
    // `vibrate` e citit doar pe Android; TypeScript nu îl are în tipurile standard.
    ...({ vibrate: ALERT_LEVELS[severity].vibration, renotify: true } as Record<string, unknown>),
  });
  return true;
}
