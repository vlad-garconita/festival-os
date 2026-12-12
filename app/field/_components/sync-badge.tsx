"use client";

import { useFieldSync, type SyncState } from "@/lib/field/sync";

const STYLE: Record<SyncState, { label: string; color: string }> = {
  online: { label: "Online", color: "var(--color-done)" },
  offline: { label: "Offline", color: "var(--color-high)" },
  syncing: { label: "Se sincronizează", color: "var(--color-medium)" },
  pending: { label: "În așteptare", color: "var(--color-high)" },
  error: { label: "Eroare sincronizare", color: "var(--color-critical)" },
};

export function SyncBadge() {
  const { state, pending, simulatedOffline } = useFieldSync();
  const { label, color } = STYLE[state];
  const count = pending.length;

  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/80 px-3 py-1.5 text-xs font-semibold"
    >
      <span
        aria-hidden
        className={`size-2 rounded-full ${state === "syncing" ? "animate-pulse" : ""}`}
        style={{ background: color }}
      />
      {label}
      {count > 0 && <span className="text-muted">· {count} pe telefon</span>}
      {simulatedOffline && <span className="text-muted">(demo)</span>}
    </span>
  );
}
