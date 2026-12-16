import type { DepartmentId } from "@/lib/types";
import { DEPARTMENT_COLOR_KEY, THEME_VARIABLES } from "./theme";

// Pictogramele echipelor, o singură sursă pentru hartă, planul 2D,
// legendă și etichete. Forme pline în pătratul 24 × 24, decupaje cu regula „evenodd”.

export const TEAM_GLYPH: Record<DepartmentId, string> = {
  // cruce
  medical: "M9 3h6v6h6v6h-6v6H9v-6H3V9h6z",
  // scut cu bifă
  securitate:
    "M12 1.5 3.5 4.7v6.6c0 5.2 3.6 9.5 8.5 11.2 4.9-1.7 8.5-6 8.5-11.2V4.7zM10.9 16.4 7 12.5l1.7-1.7 2.2 2.2 4.6-4.6 1.7 1.7z",
  // cheie
  tehnic:
    "m22.7 19-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z",
  // camion
  logistica:
    "M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.7 1.3 3 3 3s3-1.3 3-3h6c0 1.7 1.3 3 3 3s3-1.3 3-3h2v-5zM6 18.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3zM19.5 9.5l2 2.5H17V9.5zM18 18.5a1.5 1.5 0 1 1 0-3 1.5 1.5 0 0 1 0 3z",
  // mătură
  curatenie: "M10.7 1h2.6v9h-2.6zM7 11h10v3H7zM6.6 15h2.6l-.7 8H4.2zM10.4 15h3.2l.4 8h-4zM14.8 15h2.6l2.4 8h-4.3z",
};

export const departmentCss = (departmentId: DepartmentId) => `var(${THEME_VARIABLES[DEPARTMENT_COLOR_KEY[departmentId]]})`;

/** Insigna echipei în DOM sau în alt SVG: disc alb, inel și pictogramă în culoarea departamentului. */
export function TeamBadge({ departmentId, className = "size-5", ...place }: { departmentId: DepartmentId; className?: string; x?: number; y?: number; width?: number; height?: number }) {
  const color = departmentCss(departmentId);
  return (
    <svg viewBox="0 0 40 40" aria-hidden className={`shrink-0 ${className}`} {...place}>
      <circle cx="20" cy="20" r="18" fill="#fff" stroke={color} strokeWidth="3.5" />
      <path d={TEAM_GLYPH[departmentId]} fill={color} fillRule="evenodd" transform="translate(8 8)" />
    </svg>
  );
}

/** Unde e o echipă trimisă: fără răspuns, pe drum sau ajunsă. */
export type VisitState = "trimisa" | "confirmata" | "ajunsa";

/** Echipa trimisă la un incident, deasupra lui. Contur punctat = nu a răspuns încă, disc plin = vine, bifă verde = a ajuns. */
export function TeamPin({ departmentId, state, className = "size-6", ...place }: { departmentId: DepartmentId; state: VisitState; className?: string; x?: number; y?: number; width?: number; height?: number }) {
  return (
    <svg viewBox="0 0 40 40" aria-hidden className={`shrink-0 overflow-visible ${className}`} {...place}>
      {state === "trimisa" ? (
        <circle cx="20" cy="20" r="18" fill="var(--color-night)" stroke="#fff" strokeWidth="3.5" strokeDasharray="6 5.3" />
      ) : (
        <circle cx="20" cy="20" r="18" fill={departmentCss(departmentId)} stroke="#fff" strokeWidth="3.5" />
      )}
      <path d={TEAM_GLYPH[departmentId]} fill="#fff" fillRule="evenodd" transform="translate(8.6 8.6) scale(0.95)" />
      {state === "ajunsa" && (
        <g>
          <circle cx="34" cy="7" r="9" fill="var(--color-done)" stroke="var(--color-night)" strokeWidth="2.5" />
          <path d="m29.5 7 3.2 3.2 5.6-6" fill="none" stroke="var(--color-night)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}
