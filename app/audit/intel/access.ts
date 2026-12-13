import { createLocalValue } from "@/lib/field/local-value";
import type { DepartmentId } from "@/lib/types";

// Cine vede Audit-ul. Aplicația nu are încă autentificare pe server (toți clienții folosesc cheia publică
// Supabase), deci aceasta este o restricție de interfață, nu o protecție a datelor: vezi docs/AUDIT_INTELLIGENCE.md.
// - fără sesiune de teren pe acest dispozitiv: postul directorului operațional (Command Center), acces complet;
// - manager: acces, limitat la departamentul lui;
// - șef de echipă / personal: fără acces la rapoartele administrative.

interface StoredSession {
  role: "manager" | "team_lead" | "staff";
  departmentId: DepartmentId;
}

const sessionValue = createLocalValue<StoredSession | null>("festival-os.field.session", (raw) => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (parsed.role !== "manager" && parsed.role !== "team_lead" && parsed.role !== "staff") return null;
    return { role: parsed.role, departmentId: parsed.departmentId as DepartmentId };
  } catch {
    return null;
  }
});

export type AuditAccess =
  | { status: "checking" }
  | { status: "director" }
  | { status: "manager"; departmentId: DepartmentId }
  | { status: "denied" };

export function useAuditAccess(): AuditAccess {
  const session = sessionValue.useValue();
  if (session === undefined) return { status: "checking" };
  if (session === null) return { status: "director" };
  if (session.role === "manager") return { status: "manager", departmentId: session.departmentId };
  return { status: "denied" };
}
