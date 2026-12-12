"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { PATH_EDGES, PATH_NODES, ROAD_WIDTH } from "@/components/map-3d/layout";
import { useGps } from "@/lib/field/use-gps";
import { METERS_PER_UNIT, roundDistance } from "@/lib/geo";
import { MAP_SIZE, ZONES } from "@/lib/mock-data";
import type { MapPosition } from "@/lib/types";
import { MagneticButton } from "../_components/ui/magnetic-button";

const PADDING = 4;
const WIDTH = MAP_SIZE.width + PADDING * 2;
const HEIGHT = MAP_SIZE.depth + PADDING * 2;
const MAX_ZOOM = 50;
const TAP_PX = 8;
// Sub 5 m nu mai are rost să așteptăm o poziție mai bună.
const GOOD_ACCURACY_M = 5;
const GPS_SEARCH_MS = 15_000;

interface View {
  x: number;
  y: number;
  zoom: number;
}

const WHOLE_MAP: View = { x: MAP_SIZE.width / 2, y: MAP_SIZE.depth / 2, zoom: 1 };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Ține planul în cadru la orice zoom. */
function keepInside({ x, y, zoom }: View): View {
  const scale = clamp(zoom, 1, MAX_ZOOM);
  const halfWidth = WIDTH / scale / 2;
  const halfHeight = HEIGHT / scale / 2;
  return {
    zoom: scale,
    x: clamp(x, halfWidth - PADDING, MAP_SIZE.width + PADDING - halfWidth),
    y: clamp(y, halfHeight - PADDING, MAP_SIZE.depth + PADDING - halfHeight),
  };
}

/** Mărește în jurul unui punct, care rămâne sub deget. */
function zoomAround(view: View, point: MapPosition, factor: number): View {
  const zoom = clamp(view.zoom * factor, 1, MAX_ZOOM);
  const ratio = view.zoom / zoom;
  return keepInside({ zoom, x: point.x - (point.x - view.x) * ratio, y: point.y - (point.y - view.y) * ratio });
}

interface LocationPickerProps {
  zoneId: string;
  position: MapPosition | null;
  onChange: (position: MapPosition | null) => void;
  disabled: boolean;
}

// Plan 2D, ca să meargă repede pe telefon și fără internet. Pinul apare apoi și pe harta 3D.
export function LocationPicker({ zoneId, position, onChange, disabled }: LocationPickerProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [view, setView] = useState<View>(WHOLE_MAP);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const start = useRef({ x: 0, y: 0 });
  const moved = useRef(false);

  const [search, setSearch] = useState<{ accuracy: number } | null>(null);
  // Cât timp caută, pinul trece pe fiecare poziție mai precisă decât cea dinainte.
  const gps = useGps((found, accuracy) => {
    if (!search || accuracy >= search.accuracy) return;
    setSearch({ accuracy });
    place(found);
    // Cadrul cuprinde tot cercul în care te poți afla.
    setView(keepInside({ ...found, zoom: (WIDTH * METERS_PER_UNIT) / Math.max(60, accuracy * 5) }));
  });

  const width = WIDTH / view.zoom;
  const height = HEIGHT / view.zoom;
  const grid = roundDistance((width * METERS_PER_UNIT) / 5);
  const step = grid / METERS_PER_UNIT;

  function toMap(clientX: number, clientY: number): MapPosition | null {
    const matrix = svgRef.current?.getScreenCTM();
    if (!matrix) return null;
    const point = new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse());
    return { x: point.x, y: point.y };
  }

  function place({ x, y }: MapPosition) {
    // Două zecimale = 10 cm pe teren.
    onChange({
      x: Math.round(clamp(x, 0, MAP_SIZE.width) * 100) / 100,
      y: Math.round(clamp(y, 0, MAP_SIZE.depth) * 100) / 100,
    });
  }

  function onPointerDown(event: PointerEvent<SVGSVGElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    if (pointers.current.size === 0) {
      moved.current = false;
      start.current = { x: event.clientX, y: event.clientY };
    } else {
      moved.current = true;
    }
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }

  function onPointerMove(event: PointerEvent<SVGSVGElement>) {
    const before = pointers.current.get(event.pointerId);
    const pxPerUnit = svgRef.current?.getScreenCTM()?.a;
    if (!before || !pxPerUnit) return;
    const now = { x: event.clientX, y: event.clientY };
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1];
    if (!moved.current && Math.hypot(now.x - start.current.x, now.y - start.current.y) < TAP_PX) return;
    moved.current = true;
    pointers.current.set(event.pointerId, now);

    if (other) {
      const factor = Math.hypot(now.x - other.x, now.y - other.y) / Math.max(1, Math.hypot(before.x - other.x, before.y - other.y));
      const middle = toMap((now.x + other.x) / 2, (now.y + other.y) / 2);
      if (middle) setView((current) => zoomAround(current, middle, factor));
    } else {
      setView((current) =>
        keepInside({ ...current, x: current.x - (now.x - before.x) / pxPerUnit, y: current.y - (now.y - before.y) / pxPerUnit }),
      );
    }
  }

  function onPointerUp(event: PointerEvent<SVGSVGElement>) {
    const tapped = pointers.current.delete(event.pointerId) && !moved.current;
    const point = tapped && !disabled ? toMap(event.clientX, event.clientY) : null;
    if (!point) return;
    // Când legăm harta de GPS, pinul arată unde ești, deci căutarea continuă.
    if (gps.linked) stopSearch();
    place(point);
  }

  // Rotița mouse-ului. React ascultă pasiv, iar noi trebuie să oprim derularea paginii.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    function onWheel(event: WheelEvent) {
      const matrix = svg!.getScreenCTM();
      if (!matrix) return;
      event.preventDefault();
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      setView((current) => zoomAround(current, point, Math.exp(-event.deltaY * 0.002)));
    }
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, []);

  function zoomBy(factor: number) {
    const zone = ZONES.find((item) => item.id === zoneId);
    // Butoanele măresc spre pin; până îl pui, spre zona aleasă, apoi spre centrul cadrului.
    const aim = position ?? (view.zoom === 1 ? zone : undefined) ?? view;
    setView((current) => zoomAround({ ...current, ...(factor > 1 ? { x: aim.x, y: aim.y } : {}) }, factor > 1 ? aim : current, factor));
  }

  function stopSearch() {
    gps.stop();
    setSearch(null);
  }

  function findMe() {
    setSearch({ accuracy: Infinity });
    gps.start();
  }

  const { fix, stop } = gps;
  const searching = gps.active && search !== null && gps.linked;
  const goodEnough = search !== null && search.accuracy <= GOOD_ACCURACY_M;
  useEffect(() => {
    if (!searching) return;
    const timer = setTimeout(stop, goodEnough ? 0 : GPS_SEARCH_MS);
    return () => clearTimeout(timer);
  }, [searching, goodEnough, stop]);

  const accuracy = search && Number.isFinite(search.accuracy) ? Math.ceil(search.accuracy) : null;
  let gpsMessage: string | null = null;
  if (gps.error) gpsMessage = gps.error;
  else if (search && !gps.linked) gpsMessage = fix ? "Harta nu e legată încă de locul real. Pune pinul exact unde ești acum, apoi apasă „Sunt aici”." : "Caut poziția…";
  else if (search && gps.outside) gpsMessage = "Ești în afara hărții. Pune pinul cu mâna.";
  else if (search && accuracy === null) gpsMessage = "Caut poziția…";
  else if (accuracy !== null) {
    gpsMessage = `Poziție cu o marjă de ±${accuracy} m.${accuracy > 20 ? " E cam mult: verifică pinul și mută-l dacă e nevoie." : ""}`;
  }

  const right = view.x + width / 2;
  const bottom = view.y + height / 2;
  const left = view.x - width / 2;
  const top = view.y - height / 2;
  const verticals = Array.from({ length: Math.floor(right / step) - Math.ceil(left / step) + 1 }, (_, i) => (Math.ceil(left / step) + i) * step);
  const horizontals = Array.from({ length: Math.floor(bottom / step) - Math.ceil(top / step) + 1 }, (_, i) => (Math.ceil(top / step) + i) * step);
  // Mărimea pe ecran a textului, liniilor și pinului rămâne aceeași la orice zoom.
  const unit = 1 / view.zoom;

  return (
    <div>
      <p className="text-sm font-semibold">
        Locul exact <span className="ml-1 text-xs font-normal text-muted">opțional</span>
      </p>
      <div className="relative mt-2">
        <svg
          ref={svgRef}
          viewBox={`${left} ${top} ${width} ${height}`}
          role="img"
          aria-label={position ? "Planul festivalului, cu pinul pus" : "Planul festivalului, atinge ca să pui pinul"}
          data-zoom={view.zoom.toFixed(1)}
          className="w-full cursor-crosshair select-none rounded-2xl border border-white/10 bg-black/30"
          // Pe toată harta, un deget derulează pagina; după ce ai mărit, mută harta.
          style={{ touchAction: view.zoom > 1 ? "none" : "pan-y" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={(event) => pointers.current.delete(event.pointerId)}
        >
          {PATH_EDGES.map(({ from, to, kind }) => (
            <line
              key={`${from}-${to}`}
              x1={PATH_NODES[from][0]}
              y1={PATH_NODES[from][1]}
              x2={PATH_NODES[to][0]}
              y2={PATH_NODES[to][1]}
              stroke="var(--color-line)"
              strokeWidth={ROAD_WIDTH[kind]}
              strokeLinecap="round"
              opacity="0.5"
            />
          ))}
          {ZONES.map((zone) => {
            const selected = zone.id === zoneId;
            return (
              <rect
                key={zone.id}
                x={zone.x - zone.width / 2}
                y={zone.y - zone.depth / 2}
                width={zone.width}
                height={zone.depth}
                rx="0.8"
                fill="var(--color-raised)"
                stroke={selected ? "var(--color-accent)" : "var(--color-line)"}
                strokeWidth={(selected ? 0.6 : 0.3) * unit}
              />
            );
          })}
          <g stroke="var(--color-ink)" strokeWidth={0.12 * unit} opacity="0.28">
            {verticals.map((x) => (
              <line key={x} x1={x} x2={x} y1={top} y2={bottom} />
            ))}
            {horizontals.map((y) => (
              <line key={y} x1={left} x2={right} y1={y} y2={y} />
            ))}
          </g>
          {ZONES.map((zone) =>
            view.zoom >= 2 || zone.id === zoneId || zone.kind === "scena" ? (
              <text
                key={zone.id}
                x={zone.x}
                y={zone.y + zone.depth / 2 + 3.4 * unit}
                textAnchor="middle"
                fill="var(--color-ink)"
                fontSize={3 * unit}
                fontWeight="600"
              >
                {zone.name}
              </text>
            ) : null,
          )}
          {position && accuracy !== null && (
            <circle
              cx={position.x}
              cy={position.y}
              r={accuracy / METERS_PER_UNIT}
              fill="var(--color-accent)"
              fillOpacity="0.15"
              stroke="var(--color-accent)"
              strokeWidth={0.3 * unit}
            />
          )}
          {position && (
            <g transform={`translate(${position.x} ${position.y}) scale(${unit})`} aria-hidden>
              <path d="M0 0 C-1.2 -2.2 -2.6 -3.2 -2.6 -5 A2.6 2.6 0 1 1 2.6 -5 C2.6 -3.2 1.2 -2.2 0 0Z" fill="var(--color-critical)" stroke="var(--color-ink)" strokeWidth="0.35" />
              <circle cy="-5" r="0.95" fill="var(--color-ink)" />
            </g>
          )}
        </svg>
        <div className="absolute right-2 top-2 flex flex-col gap-2">
          {[
            { label: "Apropie", sign: "+", factor: 2, off: view.zoom >= MAX_ZOOM },
            { label: "Depărtează", sign: "−", factor: 0.5, off: view.zoom <= 1 },
          ].map(({ label, sign, factor, off }) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              disabled={off}
              onClick={() => zoomBy(factor)}
              className="grid size-11 place-items-center rounded-xl border border-white/15 bg-night/90 text-2xl font-bold disabled:opacity-40"
            >
              {sign}
            </button>
          ))}
        </div>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        Un pătrat = {grid} m. {position ? "Pin pus. Atinge alt loc ca să îl muți." : "Atinge planul acolo unde s-a întâmplat. Zona se alege singură."}
      </p>
      {gpsMessage && (
        <p role="status" className={`mt-2 text-sm leading-relaxed ${gps.error || gps.outside ? "text-high" : ""}`}>
          {gpsMessage}
        </p>
      )}
      <div className="mt-2 grid grid-cols-2 gap-2">
        {search && !gps.linked && fix ? (
          <MagneticButton
            variant="primary"
            block
            disabled={disabled || !position}
            onClick={() => {
              if (!position || !fix) return;
              gps.linkHere(position);
              setSearch({ accuracy: fix.accuracy });
            }}
          >
            Sunt aici
          </MagneticButton>
        ) : (
          <MagneticButton variant="secondary" block onClick={findMe} disabled={disabled || gps.active}>
            {gps.active ? "Se caută…" : "Locația mea"}
          </MagneticButton>
        )}
        <MagneticButton
          variant="ghost"
          block
          disabled={disabled || !position}
          onClick={() => {
            stopSearch();
            onChange(null);
          }}
        >
          Șterge pinul
        </MagneticButton>
        <MagneticButton variant="ghost" block onClick={() => setView(WHOLE_MAP)} disabled={view.zoom === 1}>
          Toată harta
        </MagneticButton>
        {gps.linkedByHand && (
          <MagneticButton
            variant="ghost"
            block
            disabled={disabled}
            onClick={() => {
              stopSearch();
              gps.unlink();
            }}
          >
            Releagă GPS-ul
          </MagneticButton>
        )}
      </div>
    </div>
  );
}
