import type { ComponentProps } from "react";

const VARIANTS = {
  decision: "bg-gold text-night hover:bg-gold-bright",
  action: "bg-ink text-night hover:bg-white",
  done: "bg-done text-night",
};

interface ButtonProps extends ComponentProps<"button"> {
  variant: keyof typeof VARIANTS;
}

export function Button({ variant, type = "button", className = "", ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={`w-full rounded px-4 py-3.5 font-semibold disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
