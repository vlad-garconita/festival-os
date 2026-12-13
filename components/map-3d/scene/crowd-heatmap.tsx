"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { DataTexture, LinearFilter, RGBAFormat, SRGBColorSpace, type Mesh, type MeshBasicMaterial } from "three";
import { MAP_SIZE } from "@/lib/mock-data";
import { densityField, DENSITY_LEVELS, type CrowdDensitySource } from "../crowd-density";
import { LAND } from "../layout";
import type { MapPalette } from "../palette";

interface Field {
  texture: DataTexture;
  pixels: Uint8Array;
  current: Float32Array;
  target: Float32Array;
  /** cât mai durează trecerea lină spre ultimul instantaneu (secunde) */
  settling: number;
}

type Stop = { at: number; rgb: number[] };

/**
 * Stratul de densitate: o textură netedă întinsă peste teren, sub marcaje.
 * Între două instantanee ale sursei, câmpul trece lin de la valorile vechi la cele noi.
 */
export function CrowdHeatmap({ source, palette, resolution }: { source: CrowdDensitySource; palette: MapPalette; resolution: number }) {
  const width = resolution;
  const height = Math.round((resolution * MAP_SIZE.depth) / MAP_SIZE.width);
  const mesh = useRef<Mesh>(null);
  const material = useRef<MeshBasicMaterial>(null);
  const field = useRef<Field | null>(null);

  const stops = useMemo<Stop[]>(
    () =>
      source.levels
        ? source.levels.map((level) => ({ at: level.from, rgb: hexToRgb(level.color) }))
        : DENSITY_LEVELS.map((level) => {
            const color = palette[level.colorKey];
            return { at: level.from, rgb: [color.r, color.g, color.b].map((channel) => linearToSrgb(channel) * 255) };
          }),
    [palette, source.levels],
  );

  // Textura și bufferele trăiesc cât stratul e pornit; abonarea la sursă la fel.
  useEffect(() => {
    const pixels = new Uint8Array(width * height * 4);
    const texture = new DataTexture(pixels, width, height, RGBAFormat);
    texture.colorSpace = SRGBColorSpace;
    texture.magFilter = LinearFilter;
    texture.minFilter = LinearFilter;
    texture.needsUpdate = true;
    const state: Field = { texture, pixels, current: new Float32Array(width * height), target: new Float32Array(width * height), settling: 0 };
    field.current = state;
    const target = material.current;
    if (target) {
      target.map = texture;
      target.needsUpdate = true;
    }
    if (mesh.current) mesh.current.visible = true;

    const unsubscribe = source.subscribe((snapshot) => {
      densityField(snapshot.samples, width, height, state.target);
      state.settling = 1;
    });
    return () => {
      unsubscribe();
      if (target) target.map = null;
      texture.dispose();
      field.current = null;
    };
  }, [source, width, height]);

  useFrame((_, delta) => {
    const state = field.current;
    if (!state || state.settling <= 0) return;
    state.settling = Math.max(0, state.settling - delta);
    const blend = state.settling === 0 ? 1 : Math.min(1, delta * 3);
    for (let index = 0; index < state.current.length; index += 1) {
      state.current[index] += (state.target[index] - state.current[index]) * blend;
    }
    paint(state.current, state.pixels, width, height, stops);
    state.texture.needsUpdate = true;
  });

  return (
    <mesh ref={mesh} visible={false} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.32, 0]} renderOrder={2}>
      <planeGeometry args={[MAP_SIZE.width, MAP_SIZE.depth]} />
      <meshBasicMaterial ref={material} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function hexToRgb(hex: string) {
  const value = Number.parseInt(hex.replace("#", "").slice(0, 6), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function linearToSrgb(value: number) {
  return value <= 0.0031308 ? value * 12.92 : 1.055 * Math.pow(value, 1 / 2.4) - 0.055;
}

function paint(field: Float32Array, out: Uint8Array, width: number, height: number, stops: Stop[]) {
  const first = stops[0];
  const last = stops[stops.length - 1];
  for (let row = 0; row < height; row += 1) {
    const y = MAP_SIZE.depth * (1 - (row + 0.5) / height);
    for (let column = 0; column < width; column += 1) {
      const index = row * width + column;
      const offset = index * 4;
      const x = (MAP_SIZE.width * (column + 0.5)) / width;
      const value = field[index];
      // granițe clare: nimic în afara uscatului
      if (value < 0.08 || y < LAND.minY || y > LAND.maxY || x < LAND.minX || x > LAND.maxX) {
        out[offset + 3] = 0;
        continue;
      }
      let lower = first;
      let upper = last;
      if (value <= first.at) upper = first;
      else if (value >= last.at) lower = last;
      else {
        for (let stop = 0; stop < stops.length - 1; stop += 1) {
          if (value <= stops[stop + 1].at) {
            lower = stops[stop];
            upper = stops[stop + 1];
            break;
          }
        }
      }
      const t = upper.at === lower.at ? 0 : (value - lower.at) / (upper.at - lower.at);
      out[offset] = lower.rgb[0] + (upper.rgb[0] - lower.rgb[0]) * t;
      out[offset + 1] = lower.rgb[1] + (upper.rgb[1] - lower.rgb[1]) * t;
      out[offset + 2] = lower.rgb[2] + (upper.rgb[2] - lower.rgb[2]) * t;
      const edge = Math.min(1, (value - 0.08) / 0.25);
      out[offset + 3] = Math.round(edge * edge * (0.35 + value * 0.35) * 255);
    }
  }
}
