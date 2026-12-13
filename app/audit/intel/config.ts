import { FESTIVAL } from "@/lib/mock-data";
import { FESTIVAL_TIME_ZONE } from "../history-model";

// Configurația centrului de analiză. Aplicația are un singur festival configurat (lib/mock-data.ts),
// deci filtrul „Festival” are o singură opțiune reală; nu inventăm altele.
export const AUDIT_CONFIG = {
  festivalId: "festival-os",
  festivalName: FESTIVAL.name,
  timeZone: FESTIVAL_TIME_ZONE,
  // Ziua operațională începe la această oră locală, nu la miezul nopții: un festival cântă până dimineața,
  // deci incidentele de la 02:00 aparțin serii precedente. Se poate schimba din NEXT_PUBLIC_AUDIT_DAY_START_HOUR.
  dayStartHour: clampHour(Number(process.env.NEXT_PUBLIC_AUDIT_DAY_START_HOUR ?? 6)),
  // Sub atâtea măsurători, comparațiile cu ziua precedentă nu se afișează (n-ar fi relevante).
  minComparable: 3,
  // Răspuns mai lent decât atât crește riscul unei zone.
  slowResponseMs: 10 * 60_000,
} as const;

function clampHour(value: number) {
  return Number.isInteger(value) && value >= 0 && value <= 23 ? value : 6;
}
