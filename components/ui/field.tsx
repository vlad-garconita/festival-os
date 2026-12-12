import type { ComponentProps } from "react";

/** Stilul comun al câmpurilor de formular în Glass View (input, textarea, select). */
export const GLASS_CONTROL =
  "mt-1.5 w-full rounded-[var(--radius-control)] border border-hairline-strong bg-bg-deep/60 px-3 py-2.5 text-base text-fg " +
  "shadow-[inset_0_1px_2px_rgb(0_0_0/0.45)] transition-[border-color,box-shadow] duration-200 " +
  "placeholder:text-fg-subtle hover:border-accent/40 focus-visible:border-accent focus-visible:outline-none " +
  "focus-visible:shadow-[inset_0_1px_2px_rgb(0_0_0/0.45),0_0_0_3px_rgb(62_224_255/0.2)] aria-[invalid=true]:border-high " +
  "[&_optgroup]:bg-[#0b1426] [&_option]:bg-[#0b1426]";

export const GLASS_LABEL = "block text-sm";
export const GLASS_LABEL_TEXT = "text-fg-muted";

interface LabelledProps {
  label: string;
}

export function Input({ label, className = "", ...props }: LabelledProps & ComponentProps<"input">) {
  return (
    <label className={GLASS_LABEL}>
      <span className={GLASS_LABEL_TEXT}>{label}</span>
      <input className={`${GLASS_CONTROL} ${className}`} {...props} />
    </label>
  );
}

export function Textarea({ label, className = "", ...props }: LabelledProps & ComponentProps<"textarea">) {
  return (
    <label className={GLASS_LABEL}>
      <span className={GLASS_LABEL_TEXT}>{label}</span>
      <textarea className={`${GLASS_CONTROL} leading-relaxed ${className}`} {...props} />
    </label>
  );
}
