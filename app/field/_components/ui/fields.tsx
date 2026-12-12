import type { ComponentProps, ReactNode } from "react";

interface FieldShellProps {
  label: string;
  hint?: string;
  error?: string | null;
  optional?: boolean;
  children: ReactNode;
}

function FieldLabel({ label, hint, error, optional, children }: FieldShellProps) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-semibold text-ink">{label}</span>
        {optional && <span className="text-xs text-muted">opțional</span>}
      </span>
      <span className="mt-2 block">{children}</span>
      {error ? (
        <span role="alert" className="mt-1.5 block text-sm text-critical">
          {error}
        </span>
      ) : (
        hint && <span className="mt-1.5 block text-xs text-muted">{hint}</span>
      )}
    </label>
  );
}

type Common = Omit<FieldShellProps, "children">;

export function FuturisticInput({ label, hint, error, optional, className = "", ...props }: Common & ComponentProps<"input">) {
  return (
    <FieldLabel label={label} hint={hint} error={error} optional={optional}>
      <input className={`f-field ${className}`} aria-invalid={error ? true : undefined} {...props} />
    </FieldLabel>
  );
}

export function FuturisticTextarea({ label, hint, error, optional, className = "", ...props }: Common & ComponentProps<"textarea">) {
  return (
    <FieldLabel label={label} hint={hint} error={error} optional={optional}>
      <textarea className={`f-field resize-none ${className}`} aria-invalid={error ? true : undefined} {...props} />
    </FieldLabel>
  );
}

export function FuturisticSelect({ label, hint, error, optional, className = "", ...props }: Common & ComponentProps<"select">) {
  return (
    <FieldLabel label={label} hint={hint} error={error} optional={optional}>
      <select className={`f-field ${className}`} aria-invalid={error ? true : undefined} {...props} />
    </FieldLabel>
  );
}
