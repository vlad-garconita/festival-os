"use client";

import { OrbitControls } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useCallback, useEffect, useImperativeHandle, useRef, type Ref, type RefObject } from "react";
import { MOUSE, TOUCH, Vector3, type OrthographicCamera } from "three";
import { METERS_PER_UNIT, roundDistance } from "@/lib/geo";
import { MAP_SIZE } from "@/lib/mock-data";
import { toWorld } from "../layout";

/** Ce poate cere interfața (butoane, căutare) camerei. */
export interface CameraCommands {
  zoomBy(factor: number): void;
  reset(): void;
  /** centrează pe un punct din spațiul hărții; `closeness` = de câte ori mai aproape decât vederea de ansamblu */
  flyTo(point: readonly [number, number], closeness?: number): void;
  /** apropie până când punctele umplu harta */
  fit(points: readonly (readonly [number, number])[]): void;
  faceNorth(): void;
}

export type ViewMode = "3d" | "2d";

/** Cadrul pe care trebuie să-l cuprindă vederea de ansamblu: uscatul plus o fâșie de mare. */
const FRAME = { minX: -50, maxX: 50, minZ: -35, maxZ: 32, height: 5 };
/** Cât de departe poate fi mutat centrul vederii. */
const PAN_LIMIT = { x: 50, minZ: -36, maxZ: 32 };
const DISTANCE = 160;
/** Cât acoperă sus căutarea și filtrele, în pixeli: festivalul se încadrează sub ele. */
const TOP_BAR = 52;
/** Cel mai aproape: câți metri încap pe lățimea hărții. */
const CLOSEST_METERS = 15;
/** Lungimea maximă a barei de scară, în pixeli. */
const SCALE_BAR_PX = 110;

const VIEW = {
  "3d": { polar: 0.96, azimuth: 0.42 },
  "2d": { polar: 0.0001, azimuth: 0 },
} as const;

interface ControlsLike {
  target: Vector3;
  update(): unknown;
  addEventListener(type: "start", listener: () => void): void;
  removeEventListener(type: "start", listener: () => void): void;
  minZoom: number;
  maxZoom: number;
  minPolarAngle: number;
  maxPolarAngle: number;
  minAzimuthAngle: number;
  maxAzimuthAngle: number;
  enableRotate: boolean;
}

interface Goal {
  target: Vector3;
  zoom: number;
  polar?: number;
  azimuth?: number;
}

function offsetFor(polar: number, azimuth: number) {
  return new Vector3(Math.sin(polar) * Math.sin(azimuth), Math.cos(polar), Math.sin(polar) * Math.cos(azimuth)).multiplyScalar(DISTANCE);
}

/** Zoomul ortografic la care tot cadrul încape în fereastră, pentru o orientare dată. */
function fitZoom(polar: number, azimuth: number, width: number, height: number) {
  const forward = offsetFor(polar, azimuth).normalize().negate();
  const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize();
  const up = new Vector3().crossVectors(right, forward);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const centerZ = (FRAME.minZ + FRAME.maxZ) / 2;
  for (const x of [FRAME.minX, FRAME.maxX]) {
    for (const z of [FRAME.minZ, FRAME.maxZ]) {
      for (const y of [0, FRAME.height]) {
        const corner = new Vector3(x, y, z - centerZ);
        const px = corner.dot(right);
        const py = corner.dot(up);
        minX = Math.min(minX, px);
        maxX = Math.max(maxX, px);
        minY = Math.min(minY, py);
        maxY = Math.max(maxY, py);
      }
    }
  }
  return Math.min(width / (maxX - minX), height / (maxY - minY)) * 1.02;
}

/** Mijlocul punctelor și de câte ori mai aproape decât vederea de ansamblu încap toate, cu o margine. */
function frame(points: readonly (readonly [number, number])[]) {
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return {
    target: new Vector3(...toWorld((left + right) / 2, (top + bottom) / 2)),
    closer: 0.8 * Math.min(MAP_SIZE.width / (right - left), MAP_SIZE.depth / (bottom - top)),
  };
}

const wrapAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

const CENTER = new Vector3(0, 0, (FRAME.minZ + FRAME.maxZ) / 2 + 2);

function applyRotationLimits(controls: ControlsLike, mode: ViewMode) {
  controls.enableRotate = mode === "3d";
  controls.minPolarAngle = mode === "3d" ? 0.32 : 0;
  controls.maxPolarAngle = mode === "3d" ? 1.18 : 0.0002;
  controls.minAzimuthAngle = mode === "3d" ? VIEW["3d"].azimuth - 1.25 : -Infinity;
  controls.maxAzimuthAngle = mode === "3d" ? VIEW["3d"].azimuth + 1.25 : Infinity;
}

function loosenRotationLimits(controls: ControlsLike) {
  controls.minPolarAngle = 0;
  controls.maxPolarAngle = Math.PI / 2;
  controls.minAzimuthAngle = -Infinity;
  controls.maxAzimuthAngle = Infinity;
}

export function CameraRig({
  commandsRef,
  compassRef,
  scaleRef,
  mode,
  initialFocus,
  ownRoute,
  touch,
  animate,
}: {
  commandsRef: Ref<CameraCommands>;
  compassRef: RefObject<HTMLElement | null>;
  /** bara de scară: lățimea și textul ei urmează zoomul */
  scaleRef: RefObject<HTMLElement | null>;
  mode: ViewMode;
  /** punctul pe care se deschide harta (ex. postul echipei), în spațiul hărții */
  initialFocus: readonly [number, number] | null;
  /** traseul echipei acestui telefon; harta îl încadrează singură, dacă omul n-a mișcat-o încă */
  ownRoute: readonly (readonly [number, number])[] | null;
  touch: boolean;
  animate: boolean;
}) {
  // Camera și controalele se citesc prin `get()` în efecte și din starea primită de `useFrame`,
  // pentru că sunt obiecte three.js mutabile, nu stare React.
  const get = useThree((state) => state.get);
  const hasControls = useThree((state) => state.controls !== null);
  const width = useThree((state) => state.size.width);
  const height = useThree((state) => state.size.height);
  const rig = useCallback(() => {
    const state = get();
    if (!state.controls) return null;
    return { camera: state.camera as OrthographicCamera, controls: state.controls as unknown as ControlsLike };
  }, [get]);

  const goal = useRef<Goal | null>(null);
  const userMoved = useRef(false);
  const initialized = useRef(false);
  const modeRef = useRef(mode);
  const fit = fitZoom(VIEW[mode].polar, VIEW[mode].azimuth, width, Math.max(1, height - TOP_BAR));
  const fitRef = useRef(fit);
  const initialFocusRef = useRef(initialFocus);

  useEffect(() => {
    fitRef.current = fit;
  }, [fit]);

  // Mijlocul vederii coboară odată cu spațiul rămas liber sub bara de sus.
  useEffect(() => {
    const { camera } = get();
    (camera as OrthographicCamera).setViewOffset(width, height, 0, -TOP_BAR / 2, width, height);
  }, [get, width, height]);

  // Limitele de zoom și rotație urmează mărimea ferestrei și modul 2D/3D.
  useEffect(() => {
    const current = rig();
    if (!current) return;
    current.controls.minZoom = fit * 0.75;
    current.controls.maxZoom = Math.max(fit * 9, (width * METERS_PER_UNIT) / CLOSEST_METERS);
    if (!goal.current) applyRotationLimits(current.controls, mode);
  }, [rig, hasControls, fit, width, mode]);

  // Poziția inițială: tot festivalul, sau postul echipei dacă e dat.
  useEffect(() => {
    const current = rig();
    if (!current || initialized.current) return;
    initialized.current = true;
    const { camera, controls } = current;
    const focus = initialFocusRef.current;
    const { polar, azimuth } = VIEW[modeRef.current];
    const target = focus ? new Vector3(...toWorld(focus[0], focus[1])) : CENTER.clone();
    controls.target.copy(target);
    camera.position.copy(target).add(offsetFor(polar, azimuth));
    camera.zoom = focus ? fitRef.current * 2.4 : fitRef.current;
    camera.updateProjectionMatrix();
    controls.update();
  }, [rig, hasControls]);

  // Ansamblul se reîncadrează când se schimbă mărimea, cât timp utilizatorul n-a mișcat harta.
  useEffect(() => {
    const current = rig();
    if (!current || !initialized.current || userMoved.current || initialFocusRef.current) return;
    current.camera.zoom = fit;
    current.camera.updateProjectionMatrix();
  }, [rig, fit]);

  useEffect(() => {
    const current = rig();
    if (!current || !ownRoute || userMoved.current) return;
    const { target, closer } = frame(ownRoute);
    goal.current = { target, zoom: fitRef.current * Math.min(3, Math.max(1, closer)) };
  }, [rig, hasControls, ownRoute]);

  // Trecerea 2D ↔ 3D.
  useEffect(() => {
    const current = rig();
    if (modeRef.current === mode || !current) return;
    modeRef.current = mode;
    goal.current = {
      target: current.controls.target.clone(),
      zoom: Math.max(current.camera.zoom, fitRef.current),
      polar: VIEW[mode].polar,
      azimuth: VIEW[mode].azimuth,
    };
    // în timpul tranziției camera trece prin unghiuri din afara limitelor noului mod
    loosenRotationLimits(current.controls);
  }, [rig, mode]);

  // Orice gest al utilizatorului oprește animația în curs.
  useEffect(() => {
    const current = rig();
    if (!current) return;
    const { controls } = current;
    const stop = () => {
      if (goal.current) applyRotationLimits(controls, modeRef.current);
      goal.current = null;
      userMoved.current = true;
    };
    controls.addEventListener("start", stop);
    return () => controls.removeEventListener("start", stop);
  }, [rig, hasControls]);

  useImperativeHandle(
    commandsRef,
    () => ({
      zoomBy(factor) {
        const current = rig();
        if (!current) return;
        const { camera, controls } = current;
        userMoved.current = true;
        const zoom = Math.min(controls.maxZoom, Math.max(controls.minZoom, (goal.current?.zoom ?? camera.zoom) * factor));
        goal.current = { ...goal.current, target: goal.current?.target ?? controls.target.clone(), zoom };
      },
      reset() {
        const current = rig();
        if (!current) return;
        userMoved.current = false;
        const view = VIEW[modeRef.current];
        goal.current = { target: CENTER.clone(), zoom: fitRef.current, polar: view.polar, azimuth: view.azimuth };
        loosenRotationLimits(current.controls);
      },
      flyTo(point, closeness = 2.6) {
        const current = rig();
        if (!current) return;
        userMoved.current = true;
        goal.current = {
          target: new Vector3(...toWorld(point[0], point[1])),
          zoom: Math.min(current.controls.maxZoom, Math.max(current.camera.zoom, fitRef.current * closeness)),
        };
      },
      fit(points) {
        const current = rig();
        if (!current || points.length === 0) return;
        userMoved.current = true;
        const { target, closer } = frame(points);
        // măcar o dată și jumătate mai aproape, ca apăsarea pe o bulă să se vadă mereu
        const zoom = Math.max(current.camera.zoom * 1.5, fitRef.current * closer);
        goal.current = { target, zoom: Math.min(current.controls.maxZoom, zoom) };
      },
      faceNorth() {
        const current = rig();
        if (!current) return;
        const view = VIEW[modeRef.current];
        goal.current = { target: current.controls.target.clone(), zoom: current.camera.zoom, polar: view.polar, azimuth: view.azimuth };
        loosenRotationLimits(current.controls);
      },
    }),
    [rig],
  );

  const scratch = useRef({ offset: new Vector3(), before: new Vector3() });
  useFrame((state, delta) => {
    if (!state.controls) return;
    const camera = state.camera as OrthographicCamera;
    const controls = state.controls as unknown as ControlsLike;
    const { offset, before } = scratch.current;
    const next = goal.current;
    if (next) {
      const t = animate ? 1 - Math.exp(-delta * 5) : 1;
      offset.copy(camera.position).sub(controls.target);
      const radius = offset.length();
      let polar = Math.acos(Math.min(1, Math.max(-1, offset.y / radius)));
      let azimuth = Math.atan2(offset.x, offset.z);
      if (next.polar !== undefined) polar += (next.polar - polar) * t;
      if (next.azimuth !== undefined) azimuth += wrapAngle(next.azimuth - azimuth) * t;
      controls.target.lerp(next.target, t);
      camera.zoom += (next.zoom - camera.zoom) * t;
      camera.position.copy(controls.target).add(offsetFor(polar, azimuth));
      camera.updateProjectionMatrix();
      const settled =
        controls.target.distanceTo(next.target) < 0.05 &&
        Math.abs(next.zoom - camera.zoom) < next.zoom * 0.004 &&
        (next.polar === undefined || Math.abs(next.polar - polar) < 0.002) &&
        (next.azimuth === undefined || Math.abs(wrapAngle(next.azimuth - azimuth)) < 0.002);
      if (settled) {
        goal.current = null;
        applyRotationLimits(controls, modeRef.current);
      }
    }

    // centrul vederii rămâne deasupra festivalului
    before.copy(controls.target);
    controls.target.x = Math.min(PAN_LIMIT.x, Math.max(-PAN_LIMIT.x, controls.target.x));
    controls.target.z = Math.min(PAN_LIMIT.maxZ, Math.max(PAN_LIMIT.minZ, controls.target.z));
    controls.target.y = 0;
    camera.position.add(before.sub(controls.target).negate());
    controls.update();

    if (scaleRef.current) {
      const pxPerMeter = camera.zoom / METERS_PER_UNIT;
      const meters = roundDistance(SCALE_BAR_PX / pxPerMeter);
      scaleRef.current.style.width = `${(meters * pxPerMeter).toFixed(1)}px`;
      const label = `${meters} m`;
      if (scaleRef.current.textContent !== label) scaleRef.current.textContent = label;
    }

    // busola: nordul (marea) e spre −z
    if (compassRef.current) {
      const azimuth = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
      compassRef.current.style.transform = `rotate(${(azimuth * 180) / Math.PI}deg)`;
    }
  });

  return (
    <OrbitControls
      makeDefault
      enableDamping
      dampingFactor={0.2}
      screenSpacePanning={false}
      zoomToCursor
      zoomSpeed={0.9}
      rotateSpeed={0.5}
      mouseButtons={{ LEFT: MOUSE.PAN, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.ROTATE }}
      touches={touch ? { ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_ROTATE } : { ONE: TOUCH.PAN, TWO: TOUCH.DOLLY_PAN }}
    />
  );
}
