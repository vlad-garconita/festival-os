"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { openIncidents } from "@/lib/field/open-incidents";
import { useIncidents } from "@/lib/incident-store";
import { SEVERITY_COLOR, SEVERITY_LABEL, STATUS_LABEL, formatTime, zoneName } from "@/lib/labels";
import { FESTIVAL } from "@/lib/mock-data";
import { incidentHref } from "@/lib/mobile";
import { GlassCard } from "../_components/ui/glass-card";
import { AnimatedBadge } from "../_components/ui/status-indicator";

function OpenIncidents() {
  const { incidents } = useIncidents();
  const onlyCritical = useSearchParams().get("filtru") === "critice";
  const all = openIncidents(incidents);
  const critical = openIncidents(incidents, true);
  const shown = onlyCritical ? critical : all;

  return (
    <main>
      <p className="eyebrow">{FESTIVAL.name}</p>
      <h1 className="mt-1 font-sign text-5xl font-extrabold leading-none text-holo">Incidente</h1>

      <nav aria-label="Filtru incidente" className="mt-5 grid grid-cols-2 gap-2">
        {[
          { href: "/field/incidents", label: `Deschise (${all.length})`, active: !onlyCritical },
          { href: "/field/incidents?filtru=critice", label: `Critice (${critical.length})`, active: onlyCritical },
        ].map((item) => (
          <Link key={item.href} href={item.href} replace aria-current={item.active ? "page" : undefined} className="chip flex items-center justify-center!">
            {item.label}
          </Link>
        ))}
      </nav>

      {shown.length === 0 ? (
        <GlassCard depth="card" className="mt-4 p-5 text-sm leading-relaxed text-muted">
          {onlyCritical ? "Niciun incident critic deschis." : "Niciun incident deschis."}
        </GlassCard>
      ) : (
        <ul className="mt-4 space-y-3">
          {shown.map((incident) => (
            <li key={incident.id}>
              <Link href={incidentHref(incident.id)} className="block">
                <GlassCard depth="card" lift glow={incident.triage ? SEVERITY_COLOR[incident.triage.severity] : "var(--cyan)"} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="font-bold">{incident.triage?.type ?? "În analiză"}</h2>
                      <p className="text-xs text-muted">
                        {zoneName(incident.zoneId)} · {formatTime(incident.history[0].at)} · {STATUS_LABEL[incident.status]}
                      </p>
                    </div>
                    {incident.triage && (
                      <span className="shrink-0 whitespace-nowrap">
                        <AnimatedBadge color={SEVERITY_COLOR[incident.triage.severity]}>{SEVERITY_LABEL[incident.triage.severity]}</AnimatedBadge>
                      </span>
                    )}
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm leading-relaxed">{incident.triage?.summary ?? incident.description}</p>
                </GlassCard>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export default function FieldIncidentsPage() {
  return (
    <Suspense>
      <OpenIncidents />
    </Suspense>
  );
}
