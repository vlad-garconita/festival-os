import type { VerifiedInsights } from "@/lib/ai/server/audit-insights";
import { createLocalValue } from "@/lib/field/local-value";

// Concluziile AI ale fiecărei zile. Nu există (încă) o tabelă în Supabase pentru rapoarte, deci le păstrăm
// în acest browser, legate de zi și de filtrele folosite. La date noi, raportul arată că analiza e veche.

export interface AuditInsightsResult {
  insights: VerifiedInsights;
  provider: string;
  model: string;
  generatedAt: string;
  /** câte incidente și câți pași erau în selecție la generare: dacă diferă, analiza e depășită */
  basis: { incidents: number; events: number };
}

type Store = Record<string, AuditInsightsResult>;

const insightsValue = createLocalValue<Store>("festival-os.audit.insights", (raw) => {
  try {
    const parsed: unknown = JSON.parse(raw ?? "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Store) : {};
  } catch {
    return {};
  }
});

export function insightsKey(day: string, filters: object) {
  return `${day}|${JSON.stringify(filters)}`;
}

export function useStoredInsights(key: string): AuditInsightsResult | null {
  const store = insightsValue.useValue();
  return store?.[key] ?? null;
}

export function saveInsights(key: string, result: AuditInsightsResult) {
  const current: Store = insightsValue.getSnapshot() ?? {};
  // Păstrăm cele mai recente 60 de analize.
  const entries = Object.entries({ ...current, [key]: result })
    .sort((a, b) => a[1].generatedAt.localeCompare(b[1].generatedAt))
    .slice(-60);
  insightsValue.write(Object.fromEntries(entries));
}
