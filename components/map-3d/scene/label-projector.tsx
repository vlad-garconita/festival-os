"use client";

import { useFrame } from "@react-three/fiber";
import { useRef, type RefObject } from "react";
import { Vector3, type Camera } from "three";
import type { MapView } from "../groups";
import { markerScale } from "../layout";

/**
 * Poziționează etichetele DOM (randate de `festival-map.tsx` într-un strat separat) peste
 * punctele lor 3D. Fiecare etichetă are `data-x`, `data-y`, `data-z` în coordonate de lume.
 * Un singur calcul pe cadru, fără rădăcini React suplimentare per etichetă.
 */
export function LabelProjector({ layerRef }: { layerRef: RefObject<HTMLDivElement | null> }) {
  useFrame(({ camera, size }) => placeLabels(layerRef.current, camera, size.width, size.height));
  return null;
}

const ZOOM_STEP = Math.log(1.15);
const ANGLE_STEP = 0.12;

/** Anunță vederea camerei în trepte, ca bulele să se regrupeze de câteva ori la o mărire, nu la fiecare cadru. */
export function ViewReporter({ onView }: { onView: (view: MapView) => void }) {
  const last = useRef("");
  useFrame(({ camera }) => {
    const { elements } = camera.matrixWorld;
    const steps = [
      Math.round(Math.log(camera.zoom) / ZOOM_STEP),
      // prima coloană = dreapta camerei, a treia = spre privitor
      Math.round(Math.atan2(-elements[2], elements[0]) / ANGLE_STEP),
      Math.round(Math.acos(Math.min(1, Math.max(-1, elements[9]))) / ANGLE_STEP),
    ];
    const key = steps.join();
    if (key === last.current) return;
    last.current = key;
    onView({ zoom: Math.exp(steps[0] * ZOOM_STEP), azimuth: steps[1] * ANGLE_STEP, polar: steps[2] * ANGLE_STEP });
  });
  return null;
}

const point = new Vector3();
const GAP = 3;

interface Placed {
  element: HTMLElement;
  left: number;
  top: number;
  width: number;
  height: number;
  /** 0 = stă pe loc și se vede mereu; restul se mută dacă s-ar suprapune, în ordinea asta: echipe, scene, puncte medicale, zone */
  yields: number;
}

type Shift = readonly [number, number];

/** Cât de departe se poate muta o insignă de echipă, în pixeli: pe loc, apoi tot mai departe în jurul postului. */
const AROUND: readonly Shift[] = [
  [0, 0],
  ...[26, 40, 54, 70].flatMap((radius) => [0, 180, 90, 270, 45, 135, 225, 315].map((angle): Shift => [Math.cos((angle * Math.PI) / 180) * radius, Math.sin((angle * Math.PI) / 180) * radius])),
];

/** Un nume rămâne lângă zona lui: cu un rând sau două mai jos ori mai sus, apoi puțin în lateral. */
function nameShifts({ width, height }: Placed): Shift[] {
  const row = height + GAP;
  const side = Math.min(60, width / 2 + 12);
  return [0, row, -row, row * 2, -row * 2, row * 3].flatMap((y): Shift[] => [[0, y], [side, y], [-side, y]]);
}

const overlaps = (a: Placed, b: Placed) =>
  Math.abs(a.left - b.left) < (a.width + b.width) / 2 + GAP && Math.abs(a.top - b.top) < (a.height + b.height) / 2 + GAP;

function placeLabels(layer: HTMLDivElement | null, camera: Camera & { zoom: number }, width: number, height: number) {
  if (!layer) return;
  const labels: Placed[] = [];
  for (const element of layer.children) {
    if (!(element instanceof HTMLElement)) continue;
    const { x, y, z } = element.dataset;
    if (x === undefined || y === undefined || z === undefined) continue;
    // Eticheta unui marcaj coboară odată cu el când mărești.
    const lift = Number(y) * (element.dataset.marker === undefined ? 1 : markerScale(camera.zoom));
    point.set(Number(x), lift, Number(z)).project(camera);
    const left = ((point.x + 1) / 2) * width + Number(element.dataset.dx ?? 0);
    const top = ((1 - point.y) / 2) * height + Number(element.dataset.dy ?? 0);
    if (point.z < 1 && left > -80 && left < width + 80 && top > -40 && top < height + 40) {
      labels.push({ element, left, top, width: element.offsetWidth, height: element.offsetHeight, yields: Number(element.dataset.yields ?? 0) });
    } else {
      element.style.visibility = "hidden";
    }
  }

  // Ce e mai puțin important se mută puțin. Un nume care nu are loc nicăieri se ascunde; o echipă, niciodată.
  const shown: Placed[] = [];
  for (const label of labels.sort((a, b) => a.yields - b.yields)) {
    const { left, top, yields, element } = label;
    const keep = element.dataset.keep !== undefined;
    // Un nume de la margine intră întreg în hartă, dacă zona lui se vede.
    const edge = label.width / 2 + GAP;
    const inside = (x: number) => (yields >= 1 && left > 0 && left < width ? Math.min(width - edge, Math.max(edge, x)) : x);
    const spot =
      yields === 0
        ? AROUND[0]
        : (keep ? AROUND : nameShifts(label)).find(([x, y]) => {
            const moved = { ...label, left: inside(left + x), top: top + y };
            return !shown.some((other) => overlaps(moved, other));
          }) ?? (keep ? AROUND[0] : undefined);
    if (spot) {
      label.left = inside(left + spot[0]);
      label.top = top + spot[1];
      shown.push(label);
      // Echipele venite la un incident stau deasupra bulei: și locul lor e ocupat.
      const head = Number(element.dataset.head ?? 0);
      if (head > 0) shown.push({ ...label, top: label.top - label.height / 2 - 12, width: head * 24, height: 24 });
      element.style.transform = `translate3d(${label.left.toFixed(1)}px, ${label.top.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }
    element.style.visibility = spot ? "visible" : "hidden";
  }
}
