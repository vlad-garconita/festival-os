"use client";

import { useEffect, useState } from "react";
import { useNow } from "@/app/command-center/use-now";
import { askOfflinePages, type OfflinePages } from "@/lib/field/offline-ready";
import { useFieldSync } from "@/lib/field/sync";
import { useIncidents } from "@/lib/incident-store";
import { dataAge } from "@/lib/local-copy";
import { GlassCard } from "./ui/glass-card";
import { MagneticButton } from "./ui/magnetic-button";
import { StatusIndicator } from "./ui/status-indicator";

/** De verificat înainte de festival, cât încă e internet: paginile și ultimele date sunt pe telefon? */
export function OfflineReady() {
  const { live, syncedAt } = useIncidents();
  const { online } = useFieldSync();
  const now = useNow();
  const [pages, setPages] = useState<OfflinePages | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void askOfflinePages("verifica").then((answer) => {
      if (!cancelled) setPages(answer);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function prepare() {
    setBusy(true);
    setPages(await askOfflinePages("pregateste"));
    setBusy(false);
  }

  const ready = pages?.ready === true && (syncedAt !== null || !live);
  const label = pages === undefined ? "Se verifică" : ready ? "Gata" : "Nu e gata";
  const explanation =
    pages === undefined
      ? "Verificăm ce e salvat pe telefon."
      : pages === null
        ? "Acest browser nu poate păstra aplicația pe telefon. Deschide site-ul în Chrome sau Safari, fără navigare privată."
        : ready
          ? "Aplicația se deschide și fără internet. Vezi ultimele sarcini, poți raporta și răspunde."
          : "Apasă butonul cât ai internet, ca aplicația să se deschidă și fără.";

  return (
    <GlassCard depth="card" className="p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-bold">Pregătit pentru offline</h2>
        <StatusIndicator color={ready ? "var(--color-done)" : "var(--color-high)"} label={label} className="shrink-0 text-xs font-bold uppercase" />
      </div>
      <p className="mt-1 text-sm leading-relaxed text-muted">{explanation}</p>
      {live && now !== null && <p className="mt-1 text-sm text-muted">{online ? "Datele se salvează pe telefon cât ești conectat." : `${dataAge(syncedAt, now)}.`}</p>}
      {pages && !ready && (
        <MagneticButton variant="secondary" block className="mt-4" onClick={prepare} disabled={busy || !online}>
          {busy ? "Se descarcă…" : "Pregătește telefonul"}
        </MagneticButton>
      )}
    </GlassCard>
  );
}
