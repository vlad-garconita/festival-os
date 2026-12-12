"use client";

import { useEffect, useRef } from "react";

// Doar pe desktop cu mouse și fără „reduced motion”. Pe touch nu se întâmplă nimic.
const ENABLED_QUERY = "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)";

/**
 * Efect magnetic discret: scrie în CSS variabilele --ds-mx/--ds-my (deplasarea conținutului, în px)
 * și --ds-gx/--ds-gy (poziția luminii, în %). Elementul în sine nu se mișcă, deci zona pe care
 * se dă click rămâne exact unde este. Actualizări prin requestAnimationFrame, doar transform.
 */
export function useMagnetic<T extends HTMLElement>(enabled: boolean, strength = 4) {
  const ref = useRef<T>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node || !enabled || !window.matchMedia(ENABLED_QUERY).matches) return;
    const element = node;
    let frame = 0;

    function reset() {
      cancelAnimationFrame(frame);
      for (const name of ["--ds-mx", "--ds-my", "--ds-gx", "--ds-gy"]) element.style.removeProperty(name);
    }

    function move(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const x = Math.min(Math.max((event.clientX - rect.left) / rect.width, 0), 1);
      const y = Math.min(Math.max((event.clientY - rect.top) / rect.height, 0), 1);
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        element.style.setProperty("--ds-mx", `${((x - 0.5) * 2 * strength).toFixed(2)}px`);
        element.style.setProperty("--ds-my", `${((y - 0.5) * strength).toFixed(2)}px`);
        element.style.setProperty("--ds-gx", `${(x * 100).toFixed(1)}%`);
        element.style.setProperty("--ds-gy", `${(y * 100).toFixed(1)}%`);
      });
    }

    element.addEventListener("pointermove", move);
    element.addEventListener("pointerleave", reset);
    return () => {
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerleave", reset);
      reset();
    };
  }, [enabled, strength]);

  return ref;
}
