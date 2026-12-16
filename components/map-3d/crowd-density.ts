import { MAP_SIZE } from "@/lib/mock-data";

// Un strat de căldură peste hartă, calculat din date reale (ex. riscul pe zone din Istoric).
// Aplicația nu are senzori de densitate, deci harta nu arată aglomerația publicului.

export interface CrowdSample {
  /** centrul în spațiul hărții (x ∈ [0, 100], y ∈ [0, 66]) */
  x: number;
  y: number;
  /** 0..1 */
  intensity: number;
  /** raza de influență, în unități de hartă */
  radius: number;
}

export interface CrowdSnapshot {
  samples: CrowdSample[];
  at: number;
}

export interface CrowdDensitySource {
  /** „incidente” = câmp derivat din incidentele reale (ex. riscul pe zone din Audit) */
  kind: "senzori" | "incidente";
  label: string;
  /** culorile stratului: prag 0..1 → culoare CSS hex */
  levels: readonly { id: string; label: string; from: number; color: string }[];
  /** primește instantanee noi; întoarce funcția de dezabonare */
  subscribe(listener: (snapshot: CrowdSnapshot) => void): () => void;
}

/** Câmpul de densitate (0..1) pe o grilă width × height peste hartă; rândul 0 = sud. */
export function densityField(samples: readonly CrowdSample[], width: number, height: number, out?: Float32Array) {
  const field = out ?? new Float32Array(width * height);
  for (let row = 0; row < height; row += 1) {
    const y = MAP_SIZE.depth * (1 - (row + 0.5) / height);
    for (let column = 0; column < width; column += 1) {
      const x = (MAP_SIZE.width * (column + 0.5)) / width;
      let value = 0;
      for (const sample of samples) {
        const dx = x - sample.x;
        const dy = y - sample.y;
        value += sample.intensity * Math.exp(-(dx * dx + dy * dy) / (2 * sample.radius * sample.radius));
      }
      field[row * width + column] = Math.min(1, value);
    }
  }
  return field;
}
