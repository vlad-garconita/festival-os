// Jurnalul de securitate de pe server: o linie JSON pe eveniment, citită în logurile Vercel.
// Nu scrie niciodată chei, tokenuri, coduri sau textul rapoartelor: doar tipul evenimentului și rezultatul.

export type SecurityEvent =
  | "cerere_respinsa" // origine străină, JSON greșit, format greșit
  | "cerere_prea_mare"
  | "limita_depasita"
  | "ai_neconfigurat"
  | "ai_eroare"
  | "ai_recomandare"
  | "ai_raspuns_respins";

const SECRET_FIELD = /key|token|secret|password|parola|authorization|cookie|code|cod/i;

/** Păstrează doar valori scurte și simple; câmpurile cu nume de secret sunt înlocuite. */
export function sanitizeLogFields(fields: Record<string, unknown>) {
  const clean: Record<string, string | number | boolean | null> = {};
  for (const [name, value] of Object.entries(fields)) {
    if (SECRET_FIELD.test(name)) {
      clean[name] = "[ascuns]";
    } else if (typeof value === "string") {
      clean[name] = value.replace(/[\r\n]+/g, " ").slice(0, 200);
    } else if (typeof value === "number" || typeof value === "boolean" || value === null) {
      clean[name] = value;
    }
  }
  return clean;
}

export function securityLog(
  event: SecurityEvent,
  fields: { route: string; result: "permis" | "refuzat" | "eroare"; client?: string } & Record<string, unknown>,
) {
  const line = JSON.stringify({ type: "security", at: new Date().toISOString(), event, ...sanitizeLogFields(fields) });
  if (fields.result === "permis") console.info(line);
  else console.warn(line);
}
