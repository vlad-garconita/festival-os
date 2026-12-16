"use client";

import { useNow } from "@/app/command-center/use-now";
import { dataAge } from "@/lib/local-copy";
import { useIncidents } from "@/lib/incident-store";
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
  const { state, waiting, simulatedOffline } = useFieldSync();
  const { label, color, live } = STYLE[state];

  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1.5 text-[12px] font-bold uppercase tracking-wider"
      style={{ color }}
    >
      <span aria-hidden className={`status-dot ${live ? "status-dot--live" : ""}`} style={{ ["--dot" as string]: color }} />
      {label}
      {waiting > 0 && <span className="text-muted">· {waiting}</span>}
      {simulatedOffline && <span className="text-muted normal-case">demo</span>}
    </span>
  );
}

/** Fără internet, echipa trebuie să știe cât de vechi sunt sarcinile pe care le vede. */
export function StaleNotice() {
  const { online } = useFieldSync();
  const { live, fresh, loading, syncedAt } = useIncidents();
  const now = useNow();
  if (!live || now === null || loading || (online && fresh)) return null;
  return (
    <p role="status" className="mx-auto mt-2 max-w-md px-2 text-sm leading-snug text-high">
      <span className="font-semibold">{dataAge(syncedAt, now)}.</span>{" "}
      {online ? "Se actualizează." : "Fără internet nu primești sarcini noi și nici alerte. Pentru urgențe folosește stația."}
    </p>
  );
}
