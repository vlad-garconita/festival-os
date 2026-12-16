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
  /** 0 = se vede mereu; 1, 2, 3 = cedează locul dacă s-ar suprapune (întâi rămân scenele, apoi punctele medicale) */
  yields: number;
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
    const left = ((point.x + 1) / 2) * width;
    const top = ((1 - point.y) / 2) * height;
    if (point.z < 1 && left > -80 && left < width + 80 && top > -40 && top < height + 40) {
      labels.push({ element, left, top, width: element.offsetWidth, height: element.offsetHeight, yields: Number(element.dataset.yields ?? 0) });
    } else {
      element.style.visibility = "hidden";
    }
  }

  // Două nume unul peste altul nu se pot citi: cel mai puțin important se mută cu un rând sau, dacă nu are loc, se ascunde.
  const shown: Placed[] = [];
  for (const label of labels.sort((a, b) => a.yields - b.yields)) {
    const { top } = label;
    const row = label.height + GAP;
    const spot = label.yields === 0 ? 0 : [0, row, -row, row * 2].find((shift) => {
      label.top = top + shift;
      return !shown.some((other) => overlaps(label, other));
    });
    if (spot !== undefined) {
      label.top = top + spot;
      shown.push(label);
      label.element.style.transform = `translate3d(${label.left.toFixed(1)}px, ${label.top.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }
    label.element.style.visibility = spot === undefined ? "hidden" : "visible";
  }
}
