import type { CrowdDensitySource } from "@/components/map-3d/crowd-density";
import { ZONES } from "@/lib/mock-data";
import { RISK_LABEL } from "./export";
import type { RiskLevel, ZoneRisk } from "./model";

// Riscul pe zone, ca strat de căldură pe harta 3D a lui Ștefan (aceeași interfață ca densitatea publicului).
// Câmpul vine din incidentele reale ale selecției, nu din simulare: o pată per zonă cu incidente.

export const RISK_HEX: Record<Exclude<RiskLevel, "none">, string> = {
  low: "#3dfca3",
  moderate: "#ffe14a",
  high: "#ffb04a",
  critical: "#ff4f6e",
};

const INTENSITY: Record<RiskLevel, number> = { none: 0, low: 0.3, moderate: 0.55, high: 0.75, critical: 0.95 };

export const RISK_HEAT_LEVELS = (["low", "moderate", "high", "critical"] as const).map((id, index) => ({
  id,
  label: RISK_LABEL[id].replace("Risc ", ""),
  from: [0.15, 0.45, 0.65, 0.85][index],
  color: RISK_HEX[id],
}));

export function riskHeatSource(zones: readonly ZoneRisk[]): CrowdDensitySource {
  const byId = new Map(ZONES.map((zone) => [zone.id, zone]));
  const samples = zones
    .filter((risk) => risk.level !== "none")
    .flatMap((risk) => {
      const zone = byId.get(risk.zoneId);
      return zone ? [{ x: zone.x, y: zone.y, intensity: INTENSITY[risk.level], radius: Math.max(3, Math.max(zone.width, zone.depth) * 0.42) }] : [];
    });
  return {
    kind: "incidente",
    label: "Riscul pe zone, calculat din incidentele selecției",
    levels: RISK_HEAT_LEVELS,
    subscribe(listener) {
      listener({ samples, at: Date.now() });
      return () => {};
    },
  };
}
