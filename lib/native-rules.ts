// Reguli simple pentru funcțiile native, fără pluginuri, ca să poată fi testate.

type Plan = { kind: "stop" | "tap" | "confirm" } | { kind: "alarm"; beats: { at: number; duration: number }[] };

/** Pe iPhone, vibrațiile scurte devin atingeri fine (Taptic Engine), iar alarmele rămân vibrații lungi. */
export function pulses(pattern: number | number[]): Plan {
  const list = Array.isArray(pattern) ? pattern : [pattern];
  const beats: { at: number; duration: number }[] = [];
  let at = 0;
  list.forEach((ms, index) => {
    if (index % 2 === 0 && ms > 0) beats.push({ at, duration: ms });
    at += ms;
  });
  if (beats.length === 0) return { kind: "stop" };
  if (beats.every((beat) => beat.duration <= 60)) return { kind: beats.length === 1 ? "tap" : "confirm" };
  return { kind: "alarm", beats };
}

/** iOS cere un număr pentru notificare; același subiect o înlocuiește pe cea veche. */
export function noticeId(tag: string) {
  let hash = 0;
  for (const char of tag) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return Math.abs(hash % 2_147_483_647);
}
