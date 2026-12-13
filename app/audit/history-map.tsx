"use client";

import { useId, useMemo, useState, useSyncExternalStore } from "react";
import { FestivalMap } from "@/components/map-3d/festival-map";
import { placeIncidents } from "@/components/map-3d/layout";
import { Button } from "@/components/ui/button";
import { StatusDot } from "@/components/ui/status-dot";
import { surfaceClass } from "@/components/ui/surface";
import { METERS_PER_UNIT } from "@/lib/geo";
import { zoneName } from "@/lib/labels";
import { ZONES } from "@/lib/mock-data";
import { shortId } from "./history-format";
import { mapLocation, type HistoryRecord } from "./history-model";

// Harta din Istoric = harta existentă (`components/map-3d`), montată fără modificări.
// Ce apare pe ea decide tot `placeIncidents` al hărții: incidentele rezolvate nu apar
// (limită actuală a hărții), iar statusurile reale nu se schimbă ca să le facem vizibile.

const ZONE_IDS = new Set(ZONES.map((zone) => zone.id));

// Pe telefon folosim varianta „mobile” a hărții (prop existent): căutare restrânsă la o pictogramă,
// gesturi touch și mai puține detalii, ca toate controalele să încapă.
const NARROW = "(max-width: 767px)";
function subscribeNarrow(onChange: () => void) {
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
function useNarrowScreen() {
  return useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW).matches, () => false);
}

/** Aceleași nuanțe translucide ca în Command Center, ca harta să arate la fel pe sticlă. */
const MAP_TONES =
  "[--map-panel:#0c1730] [--color-surface:rgb(59_130_255/0.12)] [--color-raised:rgb(59_130_255/0.22)] [--color-line:rgb(140_190_255/0.36)] [--color-ink:var(--color-fg)]";

interface HistoryMapProps {
  /** incidentele de pus pe hartă (lista filtrată din registru sau incidentele zilei) */
  records: HistoryRecord[];
  selectedId: string | null;
  onSelect: (incidentId: string) => void;
  title: string;
  /** dacă există, fișa incidentului selectat se poate deschide de aici (ex. din Raportul zilnic) */
  onOpen?: (incidentId: string) => void;
  className?: string;
}

export function HistoryMap({ records, selectedId, onSelect, title, onOpen, className = "" }: HistoryMapProps) {
  const incidents = useMemo(() => records.map((record) => record.incident), [records]);
  const { placed, unlocated } = useMemo(() => placeIncidents(incidents), [incidents]);
  const exact = placed.filter((item) => item.exact).length;
  const resolved = records.filter((record) => record.resolved).length;
  const selected = records.find((record) => record.incident.id === selectedId) ?? null;
  const narrow = useNarrowScreen();
  // pe ecrane înguste notele explicative sunt restrânse implicit, ca harta să aibă loc
  const [notesOpen, setNotesOpen] = useState(false);
  const notesId = useId();
  const noteCount = 2 + (resolved > 0 ? 1 : 0) + (unlocated.length > 0 ? 1 : 0);

  return (
    <section aria-label={title} className={`${surfaceClass("panel")} flex flex-col overflow-hidden ${className}`}>
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 pt-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-fg-muted">
        <span className="flex items-center gap-2">
          <StatusDot tone="secondary" />
          {title}
        </span>
        <span className="normal-case tracking-normal text-fg-subtle">
          {placed.length} pe hartă · {exact} cu pin exact
        </span>
      </header>

      <div className={`relative min-h-0 flex-1 p-3 ${MAP_TONES}`}>
        <FestivalMap incidents={incidents} selectedId={selectedId} onSelect={onSelect} variant={narrow ? "mobile" : "desktop"} />
      </div>

      <div className="space-y-2 border-t border-hairline px-4 py-3 text-xs leading-relaxed">
        {selected ? (
          <div className="flex flex-wrap items-start justify-between gap-3">
            <SelectedLocation record={selected} visible={placed.some((item) => item.incident.id === selected.incident.id)} />
            {onOpen && (
              <Button variant="secondary" size="sm" onClick={() => onOpen(selected.incident.id)}>
                Deschide fișa
              </Button>
            )}
          </div>
        ) : (
          <p className="text-fg-muted">Alege un incident din listă sau un marcaj de pe hartă.</p>
        )}
        <button
          type="button"
          aria-expanded={notesOpen}
          aria-controls={notesId}
          onClick={() => setNotesOpen((value) => !value)}
          className="flex items-center gap-1.5 font-semibold text-fg-muted transition-colors hover:text-fg md:hidden"
        >
          <span aria-hidden className={`transition-transform duration-200 ${notesOpen ? "rotate-90" : ""}`}>›</span>
          Cum se citește harta ({noteCount} note)
        </button>
        <ul id={notesId} className={`${notesOpen ? "block" : "hidden"} space-y-1 text-fg-subtle md:block`}>
          <li className="flex gap-2">
            <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
            <span>
              <span className="text-fg-muted">Pin exact</span> = locul pus de raportor. Fără pin, incidentul e arătat doar în zona lui:
              marcajul e un punct de afișare, nu locul real.
            </span>
          </li>
          {resolved > 0 && (
            <li className="flex gap-2">
              <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-done" />
              <span>
                {resolved === 1 ? "1 incident rezolvat nu apare" : `${resolved} incidente rezolvate nu apar`} pe hartă: harta afișează
                deocamdată doar incidentele nerezolvate.
              </span>
            </li>
          )}
          {unlocated.length > 0 && (
            <li className="flex gap-2">
              <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-high" />
              <span>
                {unlocated.length} cu zonă necunoscută în planul curent:{" "}
                <span className="font-mono">{unlocated.map((incident) => shortId(incident.id)).join(", ")}</span>
              </span>
            </li>
          )}
          <li className="flex gap-2">
            <span aria-hidden className="mt-1.5 size-1.5 shrink-0 rounded-full bg-secondary" />
            <span>
              <span className="text-fg-muted">Echipele apar la posturile alocate în prezent.</span> „Ocupat” se calculează doar din
              incidentele afișate pe această hartă, nu din toate incidentele festivalului. Nu este o reconstituire a situației din
              trecut și nu arată disponibilitatea reală a echipelor.
            </span>
          </li>
        </ul>
      </div>
    </section>
  );
}

function SelectedLocation({ record, visible }: { record: HistoryRecord; visible: boolean }) {
  const location = mapLocation(record.incident, ZONE_IDS);
  const id = <span className="font-mono text-fg-muted">{shortId(record.incident.id)}</span>;

  if (location.kind === "unknown_zone") {
    return (
      <p className="text-fg">
        {id} · zona <span className="font-mono">{location.zoneId}</span> nu există în planul curent, deci incidentul nu poate fi
        localizat pe hartă.
      </p>
    );
  }
  return (
    <div className="space-y-0.5">
      <p className="flex flex-wrap items-center gap-x-2 text-fg">
        {id}
        <span className={`font-semibold ${location.kind === "exact" ? "text-accent" : "text-fg"}`}>
          {location.kind === "exact" ? "Pin exact" : "Localizare aproximativă, doar zona"}
        </span>
        <span className="text-fg-muted">· {zoneName(location.zoneId)}</span>
      </p>
      {location.kind === "exact" && (
        <p className="text-fg-subtle tabular-nums">
          Coordonate pe plan: x {Math.round(location.x * METERS_PER_UNIT)} m, y {Math.round(location.y * METERS_PER_UNIT)} m (1 unitate
          de hartă = {METERS_PER_UNIT} m).
        </p>
      )}
      {!visible && (
        <p className="text-high">
          {record.resolved
            ? "Incident rezolvat: nu apare pe hartă până când harta poate afișa și incidentele rezolvate."
            : "Nu apare pe hartă cu filtrele actuale."}
        </p>
      )}
    </div>
  );
}
