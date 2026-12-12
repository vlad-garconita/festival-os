import type { ReactNode } from "react";
import { GLASS_CONTROL, GLASS_LABEL, GLASS_LABEL_TEXT } from "./field";

interface SelectFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  /** classic = aspectul de până acum (Field App); glass = Glass View (Command Center) */
  appearance?: "classic" | "glass";
}

export function SelectField({ label, value, onChange, children, appearance = "classic" }: SelectFieldProps) {
  const glass = appearance === "glass";
  return (
    <label className={glass ? GLASS_LABEL : "block text-sm"}>
      <span className={glass ? GLASS_LABEL_TEXT : "text-muted"}>{label}</span>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={
          glass ? GLASS_CONTROL : "mt-1 w-full rounded border border-line bg-raised px-3 py-3 text-base text-ink"
        }
      >
        {children}
      </select>
    </label>
  );
}
