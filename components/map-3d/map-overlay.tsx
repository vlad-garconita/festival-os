"use client";

import { useId, useMemo, useState, type ReactNode, type RefObject } from "react";
import { elapsedSinceReport, formatDuration, parseTime, sortByPriority } from "@/app/command-center/metrics";
import { useNow } from "@/app/command-center/use-now";
import { TeamMembers } from "@/components/ui/team-members";
import { departmentName, SEVERITY_COLOR, STATUS_LABEL, zoneName } from "@/lib/labels";
import { DEPARTMENTS, ZONES } from "@/lib/mock-data";
import type { DepartmentId, Incident, Team, Zone, ZoneKind } from "@/lib/types";
import type { MapLayers } from "./festival-scene";
import { awaitsDecision, groupPlace, incidentCount, levelOf, LEVELS } from "./groups";
import { BubbleArt, LEVEL_LABEL, LevelMark } from "./incident-bubble";
import { RESTRICTED_ZONE_IDS, type PlacedIncident } from "./layout";
import { TeamBadge, TeamPin } from "./team-icons";
import type { MapTheme } from "./theme";

// Interfața DOM peste scena 3D: butoane reale, accesibile de la tastatură, în afara canvasului.

// --map-panel: fundal opac pentru butoane și panouri acolo unde pagina face --color-surface translucid.
const PANEL = "rounded-lg border border-line bg-[var(--map-panel,var(--color-surface))] shadow-xl";
const ICON_BUTTON =
  "grid size-9 place-items-center rounded-md text-muted transition-colors hover:bg-raised hover:text-ink aria-pressed:bg-raised aria-pressed:text-accent-strong disabled:opacity-40";

export const ZONE_KIND_LABEL: Record<ZoneKind, string> = { scena: "Scenă", intrare: "Intrare", zona: "Zonă" };

function Icon({ path, className = "size-[18px]" }: { path: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
  );
}

const ICONS = {
  incidents: "M12 3 2.5 20h19L12 3Zm0 6v5m0 3v.01",
  teams: "M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm11.5 9v-1a4 4 0 0 0-3-3.87M16 4.13a3 3 0 0 1 0 5.74",
  labels: "M4 7V5h16v2M9 19h6M12 5v14",
  crowd: "M3 12c2-4 5-6 9-6s7 2 9 6c-2 4-5 6-9 6s-7-2-9-6Zm9 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  search: "m21 21-4.3-4.3M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15Z",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  reset: "M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5",
  fullscreen: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
  exitFullscreen: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5",
  close: "M6 6l12 12M18 6 6 18",
  legend: "M4 6h.01M4 12h.01M4 18h.01M8 6h12M8 12h12M8 18h12",
  layers: "m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5",
};

// ---- Straturi ----------------------------------------------------------------------------

const LAYER_LABELS: { key: keyof MapLayers; label: string; icon: keyof typeof ICONS }[] = [
  { key: "incidents", label: "Incidente", icon: "incidents" },
  { key: "teams", label: "Echipe", icon: "teams" },
  { key: "labels", label: "Etichete zone", icon: "labels" },
  { key: "crowd", label: "Strat de căldură", icon: "crowd" },
];

export function LayerToolbar({
  layers,
  onToggle,
  compact,
  crowdLabel,
}: {
  layers: MapLayers;
  onToggle: (key: keyof MapLayers) => void;
  compact: boolean;
  /** eticheta stratului de căldură; fără el, butonul nu apare */
  crowdLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const buttons = LAYER_LABELS.filter(({ key }) => key !== "crowd" || crowdLabel).map(({ key, label: base, icon }) => ({ key, icon, label: key === "crowd" && crowdLabel ? crowdLabel : base })).map(({ key, label, icon }) => (
    <button key={key} type="button" className={ICON_BUTTON} aria-pressed={layers[key]} onClick={() => onToggle(key)} title={label} aria-label={label}>
      <Icon path={ICONS[icon]} />
    </button>
  ));
  if (compact) {
    return (
      <div className={`${PANEL} flex items-center gap-0.5 p-0.5`}>
        <button type="button" className={ICON_BUTTON} aria-expanded={open} aria-label="Straturi hartă" title="Straturi" onClick={() => setOpen(!open)}>
          <Icon path={ICONS.layers} />
        </button>
        {open && buttons}
      </div>
    );
  }
  return (
    <div role="toolbar" aria-label="Straturi hartă" className={`${PANEL} flex gap-0.5 p-0.5`}>
      {buttons}
    </div>
  );
}

// ---- Controale de cameră ------------------------------------------------------------------

export function CameraControls({
  mode,
  onZoomIn,
  onZoomOut,
  onReset,
  onToggleMode,
  onFaceNorth,
  compassRef,
  fullscreen,
  canFullscreen,
  onToggleFullscreen,
}: {
  mode: "3d" | "2d";
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  onToggleMode: () => void;
  onFaceNorth: () => void;
  compassRef: RefObject<HTMLSpanElement | null>;
  fullscreen: boolean;
  canFullscreen: boolean;
  onToggleFullscreen: () => void;
}) {
  return (
    <div role="toolbar" aria-label="Control hartă" className={`${PANEL} flex items-center gap-0.5 p-0.5`}>
      <button type="button" className={ICON_BUTTON} onClick={onFaceNorth} aria-label="Orientează spre nord (marea)" title="Nord">
        <span ref={compassRef} className="relative block size-5 will-change-transform" aria-hidden>
          <svg viewBox="0 0 20 20" className="size-5">
            <path d="M10 1.5 13 10h-6l3-8.5Z" fill="var(--color-critical)" />
            <path d="M10 18.5 7 10h6l-3 8.5Z" fill="currentColor" opacity="0.55" />
          </svg>
        </span>
      </button>
      <button type="button" className={ICON_BUTTON} onClick={onZoomIn} aria-label="Apropie" title="Apropie (+)">
        <Icon path={ICONS.plus} />
      </button>
      <button type="button" className={ICON_BUTTON} onClick={onZoomOut} aria-label="Depărtează" title="Depărtează (−)">
        <Icon path={ICONS.minus} />
      </button>
      <button type="button" className={ICON_BUTTON} onClick={onReset} aria-label="Vedere de ansamblu" title="Vedere de ansamblu (0)">
        <Icon path={ICONS.reset} />
      </button>
      <button
        type="button"
        className={`${ICON_BUTTON} w-auto px-2 text-[12px] font-bold tracking-wide`}
        onClick={onToggleMode}
        aria-label={mode === "3d" ? "Treci la vederea 2D de sus" : "Treci la vederea 3D"}
        title="2D / 3D"
      >
        {mode === "3d" ? "2D" : "3D"}
      </button>
      {canFullscreen && (
        <button
          type="button"
          className={ICON_BUTTON}
          onClick={onToggleFullscreen}
          aria-label={fullscreen ? "Ieși din ecran complet" : "Ecran complet"}
          title="Ecran complet"
        >
          <Icon path={fullscreen ? ICONS.exitFullscreen : ICONS.fullscreen} />
        </button>
      )}
    </div>
  );
}

// ---- Căutare ------------------------------------------------------------------------------

export type SearchResult =
  | { kind: "zone"; id: string; title: string; detail: string }
  | { kind: "incident"; id: string; title: string; detail: string; color: string }
  | { kind: "team"; id: string; title: string; detail: string; departmentId: DepartmentId };

const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

export function MapSearch({
  incidents,
  teams,
  onPick,
  compact,
}: {
  incidents: Incident[];
  teams: readonly Team[];
  onPick: (result: SearchResult) => void;
  compact: boolean;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(!compact);
  const [active, setActive] = useState(0);
  const listId = useId();

  const results = useMemo<SearchResult[]>(() => {
    const needle = normalize(query.trim());
    if (!needle) return [];
    const matches = (...fields: string[]) => fields.some((field) => normalize(field).includes(needle));
    const zones: SearchResult[] = ZONES.filter((zone) => matches(zone.name, zone.id, ZONE_KIND_LABEL[zone.kind])).map((zone) => ({
      kind: "zone",
      id: zone.id,
      title: zone.name,
      detail: ZONE_KIND_LABEL[zone.kind],
    }));
    const found: SearchResult[] = incidents
      .filter((incident) => incident.status !== "rezolvat")
      .filter((incident) => matches(incident.id, incident.description, incident.triage?.type ?? "", zoneName(incident.zoneId)))
      .map((incident) => ({
        kind: "incident",
        id: incident.id,
        title: incident.triage?.type ?? "Incident neanalizat",
        detail: `${incident.id} · ${zoneName(incident.zoneId)}`,
        color: incident.triage ? SEVERITY_COLOR[incident.triage.severity] : "var(--color-low)",
      }));
    const crews: SearchResult[] = teams
      .filter((team) => matches(team.name, team.id, departmentName(team.departmentId)))
      .map((team) => ({ kind: "team", id: team.id, title: team.name, detail: `Echipă · ${zoneName(team.zoneId)}`, departmentId: team.departmentId }));
    return [...zones, ...found, ...crews].slice(0, 8);
  }, [query, incidents, teams]);

  function pick(result: SearchResult) {
    onPick(result);
    setQuery("");
    setActive(0);
    if (compact) setOpen(false);
  }

  if (!open) {
    return (
      <div className={`${PANEL} p-0.5`}>
        <button type="button" className={ICON_BUTTON} aria-label="Caută pe hartă" title="Caută" onClick={() => setOpen(true)}>
          <Icon path={ICONS.search} />
        </button>
      </div>
    );
  }

  return (
    <div className={`${PANEL} ${compact ? "w-[min(17rem,calc(100cqw-1.5rem))]" : "w-48"}`}>
      <div className="flex items-center gap-2 px-2.5">
        <Icon path={ICONS.search} className="size-4 shrink-0 text-muted" />
        <input
          type="search"
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls={listId}
          aria-activedescendant={results[active] ? `${listId}-${active}` : undefined}
          aria-label="Caută o scenă, intrare, zonă, incident sau echipă"
          placeholder="Caută pe hartă…"
          autoFocus={compact}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              setActive((index) => Math.min(results.length - 1, index + 1));
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              setActive((index) => Math.max(0, index - 1));
            } else if (event.key === "Enter" && results[active]) {
              event.preventDefault();
              pick(results[active]);
            } else if (event.key === "Escape") {
              setQuery("");
              if (compact) setOpen(false);
            }
          }}
          className="h-9 min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-muted focus:outline-none"
        />
        {compact && (
          <button type="button" className="text-muted hover:text-ink" aria-label="Închide căutarea" onClick={() => setOpen(false)}>
            <Icon path={ICONS.close} className="size-4" />
          </button>
        )}
      </div>
      {query.trim() && (
        <ul id={listId} role="listbox" aria-label="Rezultate" className="max-h-64 overflow-y-auto border-t border-line py-1">
          {results.length === 0 && <li className="px-3 py-2 text-xs text-muted">Niciun rezultat.</li>}
          {results.map((result, index) => (
            <li
              key={`${result.kind}-${result.id}`}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              onMouseEnter={() => setActive(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(result)}
              className={`flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm ${index === active ? "bg-raised" : ""}`}
            >
              {result.kind === "team" ? (
                <TeamBadge departmentId={result.departmentId} />
              ) : (
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: result.kind === "incident" ? result.color : "var(--color-accent-strong)" }}
                  aria-hidden
                />
              )}
              <span className="min-w-0 flex-1 truncate text-ink">{result.title}</span>
              <span className="shrink-0 text-[12px] text-muted">{result.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---- Panoul contextual ----------------------------------------------------------------------

function Panel({ title, kicker, onClose, children, compact }: { title: string; kicker: string; onClose: () => void; children: ReactNode; compact: boolean }) {
  return (
    <section
      aria-label={title}
      className={`${PANEL} pop-in flex max-h-full flex-col overflow-hidden ${compact ? "w-full" : "w-72"}`}
    >
      <header className="flex items-start gap-2 border-b border-line px-3.5 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-accent">{kicker}</p>
          <h3 className="truncate text-sm font-bold text-ink">{title}</h3>
        </div>
        <button type="button" onClick={onClose} className="-mr-1 rounded p-1 text-muted hover:text-ink" aria-label="Închide panoul">
          <Icon path={ICONS.close} className="size-4" />
        </button>
      </header>
      <div className="space-y-3 overflow-y-auto px-3.5 py-3 text-xs leading-relaxed">{children}</div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="text-[12px] font-semibold uppercase tracking-wider text-muted">{label}</p>
      <div className="mt-0.5 text-ink">{children}</div>
    </div>
  );
}

function IncidentRows({ incidents, onSelect, empty, selectedId, place }: {
  incidents: Incident[];
  onSelect: (id: string) => void;
  empty: string;
  selectedId?: string | null;
  /** arată și zona fiecăruia */
  place?: boolean;
}) {
  const now = useNow();
  if (incidents.length === 0) return <p className="text-muted">{empty}</p>;
  return (
    <ul className="-mx-1.5 space-y-0.5">
      {sortByPriority(incidents).map((incident) => (
        <li key={incident.id} className="[contain-intrinsic-size:auto_2rem] [content-visibility:auto]">
          <button
            type="button"
            onClick={() => onSelect(incident.id)}
            aria-pressed={selectedId === undefined ? undefined : incident.id === selectedId}
            className="flex min-h-8 w-full items-center gap-2 rounded px-1.5 py-1 text-left hover:bg-raised aria-pressed:bg-raised aria-pressed:ring-1 aria-pressed:ring-accent"
          >
            <LevelMark level={levelOf(incident)} />
            <span className="min-w-0 flex-1">
              <span className="block truncate">{incident.triage?.type ?? "Neanalizat"}</span>
              {place && <span className="block truncate text-muted">{zoneName(incident.zoneId)}</span>}
            </span>
            <span className="shrink-0 text-right">
              <span className={`block ${awaitsDecision(incident) ? "font-semibold text-accent" : "text-muted"}`}>{STATUS_LABEL[incident.status]}</span>
              {now !== null && <span className="block tabular-nums text-muted">{formatDuration(elapsedSinceReport(incident, now))}</span>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Incidentele dintr-o bulă, cele care cer o decizie primele. */
export function GroupPanel({ items, onZoom, selectedId, onSelectIncident, onClose, compact }: {
  items: PlacedIncident[];
  /** null = mărirea nu le-ar despărți */
  onZoom: (() => void) | null;
  selectedId: string | null;
  onSelectIncident: (id: string) => void;
  onClose: () => void;
  compact: boolean;
}) {
  const withoutPin = items.filter((item) => !item.exact).length;
  return (
    <Panel title={groupPlace(items)} kicker={incidentCount(items.length)} onClose={onClose} compact={compact}>
      {onZoom && (
        <button type="button" onClick={onZoom} className="w-full rounded-md border border-line px-2 py-1.5 font-semibold text-ink hover:bg-raised">
          Apropie harta aici
        </button>
      )}
      {withoutPin > 0 && (
        <p className="text-muted">{withoutPin === items.length ? "Știm doar zona, nu și locul exact." : `${withoutPin} fără loc exact: știm doar zona.`}</p>
      )}
      <IncidentRows
        incidents={items.map((item) => item.incident)}
        onSelect={onSelectIncident}
        selectedId={selectedId}
        place={new Set(items.map((item) => item.zone.id)).size > 1}
        empty="Niciun incident deschis aici pentru filtrul ales."
      />
    </Panel>
  );
}

export function ZonePanel({
  zone,
  incidents,
  teams,
  routeFromPost,
  isPost,
  onSelectIncident,
  onSelectTeam,
  onClose,
  compact,
}: {
  zone: Zone;
  incidents: Incident[];
  teams: Team[];
  routeFromPost: boolean;
  isPost: boolean;
  onSelectIncident: (id: string) => void;
  onSelectTeam: (id: string) => void;
  onClose: () => void;
  compact: boolean;
}) {
  const open = incidents.filter((incident) => incident.zoneId === zone.id && incident.status !== "rezolvat");
  return (
    <Panel title={zone.name} kicker={`${ZONE_KIND_LABEL[zone.kind]}${RESTRICTED_ZONE_IDS.has(zone.id) ? " · acces restricționat" : ""}`} onClose={onClose} compact={compact}>
      {isPost && <p className="rounded bg-accent/10 px-2 py-1 font-semibold text-accent">Postul echipei tale</p>}
      {routeFromPost && <p className="text-muted">Traseul pe alei de la postul tău este marcat pe hartă.</p>}
      <Field label={`Incidente deschise (${open.length})`}>
        <IncidentRows incidents={open} onSelect={onSelectIncident} empty="Niciun incident deschis în zonă." />
      </Field>
      <Field label="Echipe cu post aici">
        {teams.length === 0 ? (
          <p className="text-muted">Nicio echipă alocată.</p>
        ) : (
          <ul className="-mx-1.5 space-y-0.5">
            {teams.map((team) => (
              <li key={team.id}>
                <button type="button" onClick={() => onSelectTeam(team.id)} className="flex w-full items-center gap-2 rounded px-1.5 py-1 text-left hover:bg-raised">
                  <TeamBadge departmentId={team.departmentId} />
                  <span className="min-w-0 flex-1 truncate">{team.name}</span>
                  <span className="shrink-0 text-muted">{departmentName(team.departmentId)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Field>
      <p className="border-t border-line pt-2 text-[12px] text-muted">
        Amplasament fictiv (scenariu demo). Programul artiștilor nu există încă în aplicație.
      </p>
    </Panel>
  );
}

export function TeamPanel({
  team,
  busy,
  heading,
  since,
  activeIncidents,
  onSelectIncident,
  onShowPost,
  onClose,
  compact,
}: {
  team: Team;
  busy: boolean;
  /** unde merge acum, dacă e trimisă */
  heading: string | null;
  /** de când așteptăm răspunsul ei */
  since: string | null;
  activeIncidents: Incident[];
  onSelectIncident: (id: string) => void;
  onShowPost: () => void;
  onClose: () => void;
  compact: boolean;
}) {
  const now = useNow();
  const sent = parseTime(since);
  return (
    <Panel title={team.name} kicker={`Echipă · ${departmentName(team.departmentId)}`} onClose={onClose} compact={compact}>
      <Field label="Stare">
        <span className="inline-flex items-center gap-1.5 font-semibold">
          <span className="size-2 rounded-full" style={{ background: busy ? "var(--color-high)" : "var(--color-done)" }} aria-hidden />
          {busy ? "Ocupată (intervenție aprobată sau în lucru)" : "Disponibilă"}
        </span>
        {heading && <p className="mt-1 font-semibold">{heading}</p>}
        {sent !== null && now !== null && <p className="text-high">Așteptăm răspunsul de {formatDuration(now - sent)}.</p>}
      </Field>
      <Field label="Membri">
        <TeamMembers teamId={team.id} />
      </Field>
      <Field label="Locație">
        <button type="button" onClick={onShowPost} className="text-left font-semibold underline decoration-line underline-offset-2 hover:decoration-accent">
          Post alocat: {zoneName(team.zoneId)}
        </button>
        <p className="mt-0.5 text-muted">Poziția GPS nu este disponibilă: aplicația nu urmărește locația personalului.</p>
      </Field>
      <Field label={`Sarcini active (${activeIncidents.length})`}>
        <IncidentRows incidents={activeIncidents} onSelect={onSelectIncident} empty="Nicio sarcină activă." />
      </Field>
    </Panel>
  );
}

// ---- Incidente fără zonă cunoscută ---------------------------------------------------------------

export function UnlocatedIncidents({ incidents, onSelect }: { incidents: Incident[]; onSelect: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  if (incidents.length === 0) return null;
  return (
    <div className={`${PANEL} max-w-64`}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs font-semibold text-high"
      >
        <span className="size-1.5 rounded-full bg-high" aria-hidden />
        {incidents.length === 1 ? "1 incident fără zonă pe hartă" : `${incidents.length} incidente fără zonă pe hartă`}
      </button>
      {open && (
        <div className="border-t border-line px-2.5 py-2 text-xs">
          <p className="mb-1.5 text-muted">Zona raportată nu există pe hartă, deci nu primesc o poziție inventată.</p>
          <IncidentRows incidents={incidents} onSelect={onSelect} empty="" />
        </div>
      )}
    </div>
  );
}

// ---- Legendă ---------------------------------------------------------------------------------

export interface CrowdLegend {
  title: string;
  levels: readonly { id: string; label: string; color: string }[];
}

function LegendBubble({ urgent }: { urgent: number }) {
  const counts = { critica: urgent, ridicata: 1, neanalizat: 0, medie: 4, scazuta: 0 };
  return (
    <svg viewBox="0 -4 54 48" aria-hidden className="h-6 w-7 shrink-0">
      <BubbleArt group={{ total: urgent + 5, counts, worst: urgent ? "critica" : "ridicata", urgent }} selected={false} />
    </svg>
  );
}

export function MapLegend({ theme, movements, crowd, crowdLegend }: { theme: MapTheme; movements: boolean; crowd: boolean; crowdLegend?: CrowdLegend }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <div className={`${PANEL} p-0.5`}>
        <button type="button" className="flex h-9 items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-muted transition-colors hover:bg-raised hover:text-ink" aria-expanded={false} aria-label="Arată legenda" onClick={() => setOpen(true)}>
          <Icon path={ICONS.legend} />
          Legendă
        </button>
      </div>
    );
  }
  return (
    <section aria-label="Legendă" className={`${PANEL} w-56 px-3 py-2.5 text-[12px] leading-tight`}>
      <header className="mb-2 flex items-center justify-between">
        <h3 className="text-[12px] font-semibold uppercase tracking-[0.14em] text-accent">Legendă</h3>
        <button type="button" onClick={() => setOpen(false)} className="text-muted hover:text-ink" aria-label="Ascunde legenda" aria-expanded>
          <Icon path={ICONS.close} className="size-3.5" />
        </button>
      </header>
      <p className="mb-1 font-semibold text-muted">Incidente deschise</p>
      <ul className="mb-1 grid grid-cols-2 gap-x-2 gap-y-1">
        {LEVELS.map((level) => (
          <li key={level} className="flex items-center gap-1.5 text-ink">
            <LevelMark level={level} className="size-3" />
            {LEVEL_LABEL[level]}
          </li>
        ))}
      </ul>
      <ul className="mb-2 space-y-1 leading-snug text-ink">
        <li className="flex items-center gap-1.5">
          <LegendBubble urgent={0} />
          Mai multe incidente apropiate
        </li>
        <li className="flex items-center gap-1.5">
          <LegendBubble urgent={2} />
          Are 2 critice fără echipă
        </li>
      </ul>
      <p className="mb-1 font-semibold text-muted">Echipe (post alocat, nu GPS)</p>
      <ul className="mb-2 grid grid-cols-2 gap-x-2 gap-y-1">
        {DEPARTMENTS.map((department) => (
          <li key={department.id} className="flex items-center gap-1.5 text-ink">
            <TeamBadge departmentId={department.id} />
            {department.name}
          </li>
        ))}
        <li className="flex items-center gap-1.5 text-ink">
          <TeamBadge departmentId="securitate" className="size-5 opacity-40 grayscale" />
          Nu poate
        </li>
        {movements && (
          <>
            <li className="col-span-2 flex items-center gap-1.5 text-ink">
              <TeamPin departmentId="securitate" state="trimisa" className="size-5" />
              Trimisă, fără răspuns
            </li>
            <li className="col-span-2 flex items-center gap-1.5 text-ink">
              <TeamPin departmentId="securitate" state="confirmata" className="size-5" />
              A confirmat, vine
            </li>
            <li className="col-span-2 flex items-center gap-1.5 text-ink">
              <TeamPin departmentId="securitate" state="ajunsa" className="size-5" />
              A confirmat că a ajuns
            </li>
            <li className="col-span-2 flex items-center gap-1.5 text-ink">
              <svg viewBox="0 0 40 10" aria-hidden className="h-2.5 w-10 shrink-0">
                <path d="M2 5h36" stroke="var(--color-critical)" strokeWidth="5" strokeLinecap="round" />
                <path d="m10 2 5 3-5 3zm14 0 5 3-5 3z" fill="#fff" />
              </svg>
              Drum spre un incident critic
            </li>
          </>
        )}
      </ul>
      <p className="mb-1 font-semibold text-muted">Zone</p>
      <ul className="mb-1 space-y-1 text-ink">
        <li className="flex items-center gap-1.5">
          <span className="h-2 w-3 border" style={{ borderColor: theme.css.critical, opacity: 0.8 }} aria-hidden />
          Gard: acces restricționat
        </li>
      </ul>
      {crowd && crowdLegend && (
        <>
          <p className="mb-1 mt-2 font-semibold text-muted">{crowdLegend.title}</p>
          <div className="h-1.5 rounded-full" style={{ background: `linear-gradient(90deg, ${crowdLegend.levels.map((level) => level.color).join(", ")})` }} aria-hidden />
          <div className="mt-1 flex justify-between gap-1 text-muted">
            {crowdLegend.levels.map((level) => (
              <span key={level.id}>{level.label}</span>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
