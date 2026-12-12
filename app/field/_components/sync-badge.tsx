"use client";

import { useFieldSync, type SyncState } from "@/lib/field/sync";

const STYLE: Record<SyncState, { label: string; color: string; live: boolean }> = {
  online: { label: "Online", color: "var(--color-done)", live: true },
  offline: { label: "Offline", color: "var(--color-high)", live: false },
  syncing: { label: "Sincronizare", color: "var(--cyan)", live: true },
  pending: { label: "În așteptare", color: "var(--color-high)", live: true },
  error: { label: "Eroare sync", color: "var(--color-critical)", live: false },
  local: { label: "Mod demo local", color: "var(--color-muted)", live: false },
};

export function SyncBadge() {
  const { state, pending, simulatedOffline } = useFieldSync();
  const { label, color, live } = STYLE[state];

  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider"
      style={{ color }}
    >
      <span aria-hidden className={`status-dot ${live ? "status-dot--live" : ""}`} style={{ ["--dot" as string]: color }} />
      {label}
      {pending.length > 0 && <span className="text-muted">· {pending.length}</span>}
      {simulatedOffline && <span className="text-muted normal-case">demo</span>}
    </span>
  );
}
