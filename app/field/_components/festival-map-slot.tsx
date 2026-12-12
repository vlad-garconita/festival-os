"use client";

import type { IncidentStatus, Severity, ZoneKind } from "@/lib/types";

// =====================================================================================
// FestivalMapSlot — LOC REZERVAT pentru harta 3D interactivă (vezi docs/FESTIVAL_MAP_INTEGRATION.md).
// Nu e o hartă și nu simulează una: nu desenează zone, coordonate sau poziții de personal.
// Harta reală se montează aici înlocuind corpul componentei, cu aceleași props.
// =====================================================================================

export interface MapZoneRef {
  id: string; // = incidents.zone_id (ex. "poarta-a")
  name: string;
  kind: ZoneKind;
}

export interface MapIncidentRef {
  id: string;
  zoneId: string; // localizarea actuală e la nivel de zonă; nu există coordonate exacte în schema
  status: IncidentStatus;
  severity: Severity | null; // null cât timp nu e analizat
  label: string;
  reportedAt: string;
}

export interface FestivalMapSlotProps {
  festivalId: string;
  zones: MapZoneRef[];
  incidents: MapIncidentRef[]; // se actualizează în timp real din store (Supabase Realtime)
  selectedIncidentId: string | null;
  focusZoneId: string | null; // ex. postul echipei
  onSelectIncident: (incidentId: string) => void;
  onSelectZone?: (zoneId: string) => void;
  className?: string;
}

export function FestivalMapSlot({ zones, incidents, focusZoneId, className = "" }: FestivalMapSlotProps) {
  const open = incidents.filter((incident) => incident.status !== "rezolvat");
  return (
    <section
      aria-label="Harta 3D interactivă — integrare în așteptare"
      data-map-slot="festival-3d"
      className={`map-frame glass-panel relative grid aspect-[4/3] place-items-center overflow-hidden ${className}`}
    >
      <div className="map-frame__grid" aria-hidden />
      <div className="map-frame__scan" aria-hidden />
      <div aria-hidden className="map-slot__rings">
        <span />
        <span />
        <span />
      </div>
      <div className="relative z-10 max-w-[18rem] px-6 text-center">
        <p className="eyebrow text-[10px]!">Modul rezervat</p>
        <p className="mt-2 font-sign text-[26px] font-extrabold uppercase leading-[1.05] tracking-wide text-holo">
          Interactive 3D map
        </p>
        <p className="mt-1 font-mono text-[11px] font-bold uppercase tracking-[0.25em] text-[var(--violet)]">Integration pending</p>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Harta 3D se conectează aici. Datele sunt deja pregătite: {zones.length} zone, {open.length} incidente deschise
          {focusZoneId ? ", postul tău" : ""}.
        </p>
      </div>
    </section>
  );
}
