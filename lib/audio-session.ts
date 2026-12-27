// Modul audio al iPhone-ului (Safari 16.4+ și aplicația). „playback” face alarma să sune și pe silențios,
// dar cu el iOS refuză microfonul fără să mai arate fereastra de permisiune.
// De aceea, cât timp cineva folosește microfonul, alarma nu schimbă modul.

type Mode = "auto" | "playback" | "play-and-record";

const users = new Set<string>();

function setMode(mode: Mode) {
  const session = typeof navigator === "undefined" ? undefined : (navigator as unknown as { audioSession?: { type: Mode } }).audioSession;
  if (!session) return;
  try {
    session.type = mode;
  } catch {
    // nesuportat: rămâne comportamentul implicit
  }
}

export function preferPlayback() {
  if (users.size === 0) setMode("playback");
}

// Se apelează înainte de a cere microfonul.
export function takeMicrophone(user: string) {
  users.add(user);
  setMode("play-and-record");
}

export function releaseMicrophone(user: string) {
  if (users.delete(user) && users.size === 0) setMode("auto");
}
