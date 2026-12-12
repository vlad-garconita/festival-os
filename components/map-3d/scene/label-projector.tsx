"use client";

import { useFrame } from "@react-three/fiber";
import type { RefObject } from "react";
import { Vector3, type Camera } from "three";

/**
 * Poziționează etichetele DOM (randate de `festival-map.tsx` într-un strat separat) peste
 * punctele lor 3D. Fiecare etichetă are `data-x`, `data-y`, `data-z` în coordonate de lume.
 * Un singur calcul pe cadru, fără rădăcini React suplimentare per etichetă.
 */
export function LabelProjector({ layerRef }: { layerRef: RefObject<HTMLDivElement | null> }) {
  useFrame(({ camera, size }) => placeLabels(layerRef.current, camera, size.width, size.height));
  return null;
}

const point = new Vector3();

function placeLabels(layer: HTMLDivElement | null, camera: Camera, width: number, height: number) {
  if (!layer) return;
  for (const element of layer.children) {
    if (!(element instanceof HTMLElement)) continue;
    const { x, y, z } = element.dataset;
    if (x === undefined || y === undefined || z === undefined) continue;
    point.set(Number(x), Number(y), Number(z)).project(camera);
    const left = ((point.x + 1) / 2) * width;
    const top = ((1 - point.y) / 2) * height;
    const visible = point.z < 1 && left > -80 && left < width + 80 && top > -40 && top < height + 40;
    element.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0) translate(-50%, -50%)`;
    element.style.visibility = visible ? "visible" : "hidden";
  }
}
