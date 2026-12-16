// Datele fixe și logica simplă a formularului de raportare (app/field/report/report-form.tsx).

export const TITLE_LIMIT = 80;
export const DESCRIPTION_LIMIT = 600;

/**
 * Cele 10 categorii. Eticheta ajunge exact așa în descriere („titlu [Categorie]: …”) și e citită de Audit
 * (app/audit/history-model.ts, REPORTER_CATEGORY): nu schimba textele fără să schimbi și acolo.
 */
export const REPORT_CATEGORIES = [
  { label: "Securitate", color: "#5b8cff", icon: "M12 3l7 3v5c0 5-3.5 8.6-7 10-3.5-1.4-7-5-7-10V6z" },
  { label: "Medical", color: "#ff5a64", icon: "M4 8h16v12H4zM9 8V5h6v3M12 11v6M9 14h6" },
  { label: "Aglomerație", color: "#f7b538", icon: "M9 11a3 3 0 100-6 3 3 0 000 6zM3 20a6 6 0 0112 0M16 5.2a3 3 0 010 5.6M21 20a6 6 0 00-3.5-5.4" },
  { label: "Tehnic", color: "#f6a623", icon: "M14.7 6.3a4 4 0 00-5.4 5.2L3 17.8 6.2 21l6.3-6.3a4 4 0 005.2-5.4l-2.5 2.5-2.4-.6-.6-2.4z" },
  { label: "Infrastructură", color: "#ff8a3d", icon: "M3 9h18v6H3zM6 15v5M18 15v5M8 9l-3 6M14 9l-3 6M20 9l-3 6" },
  { label: "Logistică", color: "#a879ff", icon: "M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9" },
  { label: "Acces și bilete", color: "#ff5c9a", icon: "M3 7h18v3a2 2 0 000 4v3H3v-3a2 2 0 000-4zM15 7v10" },
  { label: "Curățenie", color: "#39e6ff", icon: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 15l.7 1.8 1.8.7-1.8.7L19 20l-.7-1.8-1.8-.7 1.8-.7z" },
  { label: "Vreme", color: "#6aa8ff", icon: "M7 19h10a4 4 0 000-8 5 5 0 00-9.7 1.6A3.2 3.2 0 007 19zM8 3v2M3.6 6.6L5 8M2 11h2" },
  { label: "Altceva", color: "#9aa4b2", icon: "M12 21a9 9 0 100-18 9 9 0 000 18zM8 12h.01M12 12h.01M16 12h.01" },
] as const;

export type ReportCategory = (typeof REPORT_CATEGORIES)[number]["label"];
