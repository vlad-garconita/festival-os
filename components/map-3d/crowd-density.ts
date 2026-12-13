import { MAP_SIZE } from "@/lib/mock-data";

// =====================================================================================
// Densitatea mulțimii. Aplicația NU are senzori de densitate și nici date în baza de date,
// deci stratul folosește o SIMULARE, ținută separat de datele reale și etichetată ca atare
// în interfață. Când va exista o sursă reală, se implementează `CrowdDensitySource` cu
// `kind: "senzori"` și se dă hărții în locul simulării; vizualizarea nu se schimbă.
// =====================================================================================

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
  kind: "simulare" | "senzori" | "incidente";
  label: string;
  /** culorile proprii ale stratului (prag 0..1 → culoare CSS hex); lipsă = nivelurile de densitate */
  levels?: readonly { id: string; label: string; from: number; color: string }[];
  /** primește instantanee noi; întoarce funcția de dezabonare */
  subscribe(listener: (snapshot: CrowdSnapshot) => void): () => void;
}

export const DENSITY_LEVELS = [
  { id: "scazuta", label: "Scăzută", from: 0.15, colorKey: "done" },
  { id: "moderata", label: "Moderată", from: 0.4, colorKey: "medium" },
  { id: "ridicata", label: "Ridicată", from: 0.65, colorKey: "high" },
  { id: "critica", label: "Critică", from: 0.85, colorKey: "critical" },
] as const;

/** Puncte de aglomerare fictive: publicul scenelor, cozile de la intrări, food court. */
const HOTSPOTS: (CrowdSample & { speed: number; phase: number; swing: number })[] = [
  { x: 50, y: 22, intensity: 0.92, radius: 7.5, speed: 0.21, phase: 0, swing: 0.1 },
  { x: 44, y: 26, intensity: 0.7, radius: 6, speed: 0.17, phase: 1.3, swing: 0.12 },
  { x: 57, y: 26, intensity: 0.72, radius: 6, speed: 0.19, phase: 2.1, swing: 0.12 },
  { x: 28, y: 25, intensity: 0.6, radius: 5.5, speed: 0.13, phase: 0.6, swing: 0.18 },
  { x: 86, y: 25, intensity: 0.55, radius: 5, speed: 0.15, phase: 2.8, swing: 0.2 },
  { x: 66, y: 41, intensity: 0.58, radius: 6, speed: 0.11, phase: 1.9, swing: 0.15 },
  { x: 68, y: 23, intensity: 0.45, radius: 4.5, speed: 0.23, phase: 0.9, swing: 0.15 },
  { x: 50, y: 53, intensity: 0.78, radius: 4.5, speed: 0.27, phase: 0.2, swing: 0.17 },
  { x: 90, y: 46, intensity: 0.42, radius: 3.8, speed: 0.25, phase: 1.1, swing: 0.15 },
  { x: 24, y: 55, intensity: 0.4, radius: 3.8, speed: 0.22, phase: 2.4, swing: 0.15 },
  { x: 50, y: 34, intensity: 0.38, radius: 5, speed: 0.12, phase: 3.1, swing: 0.1 },
  { x: 12, y: 46, intensity: 0.26, radius: 7, speed: 0.08, phase: 0.4, swing: 0.08 },
  { x: 80, y: 56, intensity: 0.36, radius: 3, speed: 0.3, phase: 1.7, swing: 0.15 },
];

/** Sursa simulată: valori deterministe care variază lent în timp. Nu sunt măsurători. */
export function createSimulatedCrowdSource(intervalMs = 4000): CrowdDensitySource {
  return {
    kind: "simulare",
    label: "Simulare demonstrativă: nu sunt măsurători reale",
    subscribe(listener) {
      const emit = () => {
        const t = Date.now() / 1000;
        listener({
          at: Date.now(),
          samples: HOTSPOTS.map(({ speed, phase, swing, ...sample }) => ({
            ...sample,
            intensity: Math.min(1, Math.max(0, sample.intensity + Math.sin(t * speed + phase) * swing)),
          })),
        });
      };
      emit();
      const timer = window.setInterval(emit, intervalMs);
      return () => window.clearInterval(timer);
    },
  };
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
