"use client";

import { useState } from "react";
import { Button, type ButtonSize } from "@/components/ui/button";

/** Acțiune care nu se poate anula: prima apăsare întreabă, a doua o face. */
export function ConfirmButton({ label, question, confirm, size, variant = "danger", disabled, onConfirm }: {
  label: string;
  question: string;
  confirm: string;
  size?: ButtonSize;
  variant?: "danger" | "secondary";
  disabled?: boolean;
  onConfirm: () => Promise<unknown>;
}) {
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState(false);

  if (!asking) {
    return (
      <Button variant={variant} size={size} disabled={disabled} onClick={() => setAsking(true)}>
        {label}
      </Button>
    );
  }

  async function run() {
    setPending(true);
    await onConfirm();
    setPending(false);
    setAsking(false);
  }

  return (
    <div role="alertdialog" aria-label={question} className="w-full space-y-3 rounded-[var(--radius-control)] border border-critical/40 bg-critical/[0.07] p-3 text-sm">
      <p className="text-fg">{question}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant={variant} size="sm" loading={pending} onClick={() => void run()}>
          {confirm}
        </Button>
        <Button variant="ghost" size="sm" autoFocus disabled={pending} onClick={() => setAsking(false)}>
          Renunță
        </Button>
      </div>
    </div>
  );
}
