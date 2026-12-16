import type { DepartmentId } from "@/lib/types";

// Datele fixe și logica simplă a formularului de raportare (app/field/report/report-form.tsx).

export const TITLE_LIMIT = 80;
export const DESCRIPTION_LIMIT = 600;

/**
 * Categoriile = departamentele din ierarhie (DEPARTMENTS în lib/mock-data.ts), ca raportul să ajungă la cine se ocupă.
 * Eticheta ajunge exact așa în descriere („titlu [Categorie]: …”) și e citită de Audit
 * (app/audit/history-model.ts, REPORTER_CATEGORY): nu schimba textele fără să schimbi și acolo.
 */
export const REPORT_CATEGORIES = [
  { label: "Securitate", departmentId: "securitate", color: "#5b8cff", icon: "M12 3l7 3v5c0 5-3.5 8.6-7 10-3.5-1.4-7-5-7-10V6z" },
  { label: "Medical", departmentId: "medical", color: "#ff5a64", icon: "M4 8h16v12H4zM9 8V5h6v3M12 11v6M9 14h6" },
  { label: "Tehnic", departmentId: "tehnic", color: "#f6a623", icon: "M14.7 6.3a4 4 0 00-5.4 5.2L3 17.8 6.2 21l6.3-6.3a4 4 0 005.2-5.4l-2.5 2.5-2.4-.6-.6-2.4z" },
  { label: "Logistică", departmentId: "logistica", color: "#a879ff", icon: "M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9" },
  // mătură: coada, legătura și peria
  { label: "Curățenie", departmentId: "curatenie", color: "#39e6ff", icon: "M21 3l-7.5 7.5M10.5 8.5l5 5M10.5 8.5L4 12l-1.5 9.5L12 20l3.5-6.5M7.5 14l-3 6.8M11 15.5l-4.5 5" },
] as const satisfies readonly { label: string; departmentId: DepartmentId; color: string; icon: string }[];

export type ReportCategory = (typeof REPORT_CATEGORIES)[number]["label"];
