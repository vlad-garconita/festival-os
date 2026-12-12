"use client";

import { useRef, useState, type MouseEvent } from "react";
import { PATH_EDGES, PATH_NODES, ROAD_WIDTH } from "@/components/map-3d/layout";
import { MAP_SIZE, ZONES } from "@/lib/mock-data";
import type { MapPosition } from "@/lib/types";
import { MagneticButton } from "../_components/ui/magnetic-button";

const ZOOM = 2.6;
const PADDING = 4;

interface LocationPickerProps {
  zoneId: string;
  position: MapPosition | null;
  onChange: (position: MapPosition | null) => void;
  disabled: boolean;
}

// Plan 2D, ca să meargă repede pe telefon și fără internet. Pinul apare apoi și pe harta 3D.
export function LocationPicker({ zoneId, position, onChange, disabled }: LocationPickerProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [zoomed, setZoomed] = useState(false);
  const [center, setCenter] = useState<MapPosition>({ x: MAP_SIZE.width / 2, y: MAP_SIZE.depth / 2 });

  const scale = zoomed ? ZOOM : 1;
  const width = (MAP_SIZE.width + PADDING * 2) / scale;
  const height = (MAP_SIZE.depth + PADDING * 2) / scale;
  const left = zoomed ? center.x - width / 2 : -PADDING;
  const top = zoomed ? center.y - height / 2 : -PADDING;

  function place(event: MouseEvent<SVGSVGElement>) {
    const matrix = svgRef.current?.getScreenCTM();
    if (disabled || !matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    onChange({
      x: Math.round(Math.min(MAP_SIZE.width, Math.max(0, point.x)) * 10) / 10,
      y: Math.round(Math.min(MAP_SIZE.depth, Math.max(0, point.y)) * 10) / 10,
    });
  }

  function toggleZoom() {
    const zone = ZONES.find((item) => item.id === zoneId);
    if (!zoomed) setCenter(position ?? (zone ? { x: zone.x, y: zone.y } : center));
    setZoomed(!zoomed);
  }

  return (
    <div>
      <p className="text-sm font-semibold">
        Locul exact <span className="ml-1 text-xs font-normal text-muted">opțional</span>
      </p>
      <svg
        ref={svgRef}
        viewBox={`${left} ${top} ${width} ${height}`}
        role="img"
        aria-label={position ? "Planul festivalului, cu pinul pus" : "Planul festivalului, atinge ca să pui pinul"}
        className="mt-2 w-full cursor-crosshair select-none rounded-2xl border border-white/10 bg-black/30"
        onClick={place}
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
            <g key={zone.id}>
              <rect
                x={zone.x - zone.width / 2}
                y={zone.y - zone.depth / 2}
                width={zone.width}
                height={zone.depth}
                rx="0.8"
                fill="var(--color-raised)"
                stroke={selected ? "var(--color-accent)" : "var(--color-line)"}
                strokeWidth={selected ? 0.6 : 0.3}
              />
              {(zoomed || selected || zone.kind === "scena") && (
                <text
                  x={zone.x}
                  y={zone.y + zone.depth / 2 + (zoomed ? 1.9 : 3.4)}
                  textAnchor="middle"
                  fill="var(--color-ink)"
                  fontSize={zoomed ? 1.5 : 3}
                  fontWeight="600"
                >
                  {zone.name}
                </text>
              )}
            </g>
          );
        })}
        {position && (
          <g transform={`translate(${position.x} ${position.y}) scale(${1 / Math.sqrt(scale)})`} aria-hidden>
            <path d="M0 0 C-1.2 -2.2 -2.6 -3.2 -2.6 -5 A2.6 2.6 0 1 1 2.6 -5 C2.6 -3.2 1.2 -2.2 0 0Z" fill="var(--color-critical)" stroke="var(--color-ink)" strokeWidth="0.35" />
            <circle cy="-5" r="0.95" fill="var(--color-ink)" />
          </g>
        )}
      </svg>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        {position ? "Pin pus. Atinge alt loc ca să îl muți." : "Atinge planul acolo unde s-a întâmplat. Zona se alege singură."}
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <MagneticButton type="button" variant="ghost" block onClick={toggleZoom} disabled={disabled}>
          {zoomed ? "Toată harta" : "Mărește"}
        </MagneticButton>
        <MagneticButton type="button" variant="ghost" block onClick={() => onChange(null)} disabled={disabled || !position}>
          Șterge pinul
        </MagneticButton>
      </div>
    </div>
  );
}
