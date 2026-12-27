"use client";

import { useEffect, useRef } from "react";
import { vibrate } from "@/lib/native";

// Efect magnetic: elementul urmărește ușor cursorul, cu o mișcare de tip arc (spring),
// și revine lin la loc când cursorul pleacă. Doar pentru mouse; pe touch dă un mic feedback haptic.
export function useMagnetic<T extends HTMLElement>(strength = 0.3) {
  const ref = useRef<T>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    let targetX = 0;
    let targetY = 0;
    let x = 0;
    let y = 0;
    let velocityX = 0;
    let velocityY = 0;
    let frame = 0;

    const tick = () => {
      const stiffness = 0.16;
      const damping = 0.74;
      velocityX = (velocityX + (targetX - x) * stiffness) * damping;
      velocityY = (velocityY + (targetY - y) * stiffness) * damping;
      x += velocityX;
      y += velocityY;
      element.style.setProperty("--mag-x", `${x.toFixed(2)}px`);
      element.style.setProperty("--mag-y", `${y.toFixed(2)}px`);
      const settled =
        Math.abs(targetX - x) < 0.05 && Math.abs(targetY - y) < 0.05 && Math.abs(velocityX) < 0.05 && Math.abs(velocityY) < 0.05;
      frame = settled ? 0 : requestAnimationFrame(tick);
    };
    const start = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || reducedMotion.matches || !finePointer.matches) return;
      const rect = element.getBoundingClientRect();
      targetX = (event.clientX - (rect.left + rect.width / 2)) * strength;
      targetY = (event.clientY - (rect.top + rect.height / 2)) * strength;
      element.style.setProperty("--glow-x", `${event.clientX - rect.left}px`);
      element.style.setProperty("--glow-y", `${event.clientY - rect.top}px`);
      start();
    };
    const onLeave = () => {
      targetX = 0;
      targetY = 0;
      start();
    };
    const onDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") vibrate(8);
    };

    element.addEventListener("pointermove", onMove);
    element.addEventListener("pointerleave", onLeave);
    element.addEventListener("pointerdown", onDown);
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("pointerleave", onLeave);
      element.removeEventListener("pointerdown", onDown);
    };
  }, [strength]);

  return ref;
}
