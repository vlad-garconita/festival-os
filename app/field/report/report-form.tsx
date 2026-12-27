"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useFieldSession } from "@/lib/field/session";
import { useIncidents } from "@/lib/incident-store";
import { MIN_TITLE, useFieldSync, type IncidentReport } from "@/lib/field/sync";
import { vibrationSupported } from "@/lib/field/alerts";
import { vibrate } from "@/lib/native";
import {
  REPORT_CATEGORIES,
  DESCRIPTION_LIMIT,
  TITLE_LIMIT,
} from "@/lib/field/report-form";
import { nearestZone } from "@/components/map-3d/layout";
import { DEPARTMENTS, MAP_SIZE, ZONES } from "@/lib/mock-data";
import { SEVERITY_COLOR, SEVERITY_LABEL } from "@/lib/labels";
import type { DepartmentId, MapPosition, Severity } from "@/lib/types";
import { FuturisticSelect } from "../_components/ui/fields";
import { MagneticButton } from "../_components/ui/magnetic-button";
import { LocationPicker } from "./location-picker";
import { PhotoCapture } from "./photo-capture";
import { SubmitOverlay, type OverlayState } from "./submit-overlay";
import {
  clearDraft,
  readDraft,
  readDraftPhoto,
  writeDraft,
  writeDraftPhoto,
} from "./draft";
import { useDictation } from "./use-dictation";

// Un singur pas: doar titlul e obligatoriu, restul ajută echipa. Butonul de trimitere e mereu la îndemână.
// Categoria și severitatea sunt indicii pentru AI și manager; clasificarea finală o face AI-ul, decizia o ia managerul.

const SEVERITIES: Severity[] = ["scazuta", "medie", "ridicata", "critica"];

// Codul QR lipit într-un loc deschide /field/report?x=50&y=58, cu pinul deja pus.
function positionFromLink(): MapPosition | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  if (!params.get("x") || !params.get("y")) return null;
  const x = Number(params.get("x"));
  const y = Number(params.get("y"));
  return x >= 0 && x <= MAP_SIZE.width && y >= 0 && y <= MAP_SIZE.depth
    ? { x, y }
    : null;
}

// Butonul fix și ecranul de trimitere ies din pagină printr-un portal: animația de intrare a paginii
// (transform) ar face altfel ca `position: fixed` să se raporteze la pagină, nu la ecran.
const noopSubscribe = () => () => {};
function useMounted() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

function haptic(pattern: number | number[]) {
  if (vibrationSupported()) vibrate(pattern);
}

function Icon({
  path,
  className = "size-5",
}: {
  path: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={path} />
    </svg>
  );
}

function Label({
  children,
  aside,
  htmlFor,
}: {
  children: ReactNode;
  aside?: ReactNode;
  htmlFor?: string;
}) {
  return (
    <div className="mb-2 flex items-baseline justify-between gap-3">
      {htmlFor ? (
        <label htmlFor={htmlFor} className="text-[15px] font-semibold text-ink">
          {children}
        </label>
      ) : (
        <span className="text-[15px] font-semibold text-ink">{children}</span>
      )}
      {aside && <span className="text-xs text-muted">{aside}</span>}
    </div>
  );
}

export function ReportForm() {
  const { team } = useFieldSession();
  const { reportIncident, online, state: syncState } = useFieldSync();
  const { error: storeError } = useIncidents();

  // Ciorna salvată (dacă ai închis aplicația la jumătate) sau un pin venit din codul QR.
  const [initial] = useState(() => {
    const draft = readDraft();
    const linked = positionFromLink();
    return { draft, linked };
  });
  const startPosition = initial.linked ?? initial.draft?.position ?? null;

  const [title, setTitle] = useState(initial.draft?.title ?? "");
  const [category, setCategory] = useState<string | null>(
    initial.draft?.category ?? null,
  );
  const [description, setDescription] = useState(
    initial.draft?.description ?? "",
  );
  const [severity, setSeverity] = useState<Severity | null>(
    initial.draft?.severity ?? null,
  );
  const [departmentId, setDepartmentId] = useState<DepartmentId | "">(
    initial.draft?.departmentId ?? "",
  );
  const [position, setPosition] = useState<MapPosition | null>(startPosition);
  const [zoneId, setZoneId] = useState(
    initial.linked
      ? nearestZone(initial.linked).id
      : (initial.draft?.zoneId ?? team?.zoneId ?? ZONES[0].id),
  );
  const [fisier, setFisier] = useState<File | null>(null);
  const [touched, setTouched] = useState(false);
  const [overlay, setOverlay] = useState<OverlayState | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const sending = useRef(false);
  const titleInput = useRef<HTMLInputElement>(null);

  const mounted = useMounted();
  const busy = overlay?.kind === "sending";
  const titleError =
    touched && title.trim().length < MIN_TITLE
      ? "Scrie pe scurt ce s-a întâmplat (cel puțin 3 caractere)."
      : null;

  // Ciorna: textul la fiecare schimbare, poza o singură dată, când o alegi.
  useEffect(() => {
    if (overlay?.kind === "result") return;
    writeDraft({
      title,
      category,
      description,
      severity,
      departmentId,
      zoneId,
      position,
    });
  }, [
    title,
    category,
    description,
    severity,
    departmentId,
    zoneId,
    position,
    overlay,
  ]);

  useEffect(() => {
    let cancelled = false;
    readDraftPhoto().then((file) => {
      if (!cancelled && file) setFisier((current) => current ?? file);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function choosePhoto(file: File | null) {
    setFisier(file);
    void writeDraftPhoto(file);
  }

  const dictation = useDictation((text) =>
    setDescription((current) =>
      `${current}${current && !/\s$/.test(current) ? " " : ""}${text}`.slice(
        0,
        DESCRIPTION_LIMIT,
      ),
    ),
  );

  function choosePosition(next: MapPosition | null) {
    setPosition(next);
    if (next) setZoneId(nearestZone(next).id);
  }

  function chooseZone(next: string) {
    setZoneId(next);
    setPosition(null);
  }

  function chooseSeverity(item: Severity) {
    const next = severity === item ? null : item;
    setSeverity(next);
    if (next === "critica") haptic([20, 40, 20]);
  }

  async function handleSubmit(event?: { preventDefault(): void }) {
    event?.preventDefault();
    setTouched(true);
    if (sending.current) return; // dublu-tap: a doua apăsare nu mai trimite nimic
    if (title.trim().length < MIN_TITLE) {
      titleInput.current?.focus();
      return;
    }

    const raport: IncidentReport = {
      title,
      category,
      description,
      severity,
      departmentId: departmentId || null,
      zoneId,
      position,
    };
    const hadPhoto = fisier !== null;
    sending.current = true;
    setFailure(null);
    setOverlay({
      kind: "sending",
      stage: hadPhoto ? "photo" : "sending",
      online,
    });
    try {
      const result = await reportIncident(raport, fisier, (stage) =>
        setOverlay({ kind: "sending", stage, online }),
      );
      // Raportul e salvat (pe server sau în coada de pe telefon): abia acum ștergem ciorna.
      await clearDraft();
      if (result.delivered) haptic([30, 60, 30]);
      setOverlay({ kind: "result", result, hadPhoto });
    } catch (error) {
      // Nu ștergem nimic din formular: utilizatorul reîncearcă cu aceleași date.
      setOverlay(null);
      setFailure(
        error instanceof Error
          ? error.message
          : "Raportul nu a putut fi trimis.",
      );
      haptic(200);
    } finally {
      sending.current = false;
    }
  }

  function reset() {
    setTitle("");
    setCategory(null);
    setDescription("");
    setSeverity(null);
    setDepartmentId("");
    setPosition(null);
    setZoneId(team?.zoneId ?? ZONES[0].id);
    setFisier(null);
    setTouched(false);
    setFailure(null);
    setOverlay(null);
    window.scrollTo({ top: 0 });
  }

  const statusLine =
    syncState === "online"
      ? {
          color: "var(--color-done)",
          text: "Se trimite instant la Centrul de Comandă",
        }
      : syncState === "local"
        ? {
            color: "var(--color-muted)",
            text: "Mod demo: raportul rămâne în acest browser",
          }
        : !online
          ? {
              color: "var(--color-high)",
              text: "Offline: raportul rămâne pe telefon până revine internetul",
            }
          : syncState === "error"
            ? {
                color: "var(--color-critical)",
                text: "Probleme de conexiune: raportul se trimite când răspunde serverul",
              }
            : {
                color: "var(--cyan)",
                text: "Se conectează la Centrul de Comandă…",
              };

  return (
    <main className="report-page">
      <p className="eyebrow">Incident nou</p>
      <h1 className="mt-2 text-[2rem] font-bold leading-tight tracking-tight">
        Raportează incident
      </h1>
      <p
        className="mt-2 flex items-center gap-2 text-sm text-muted"
        role="status"
      >
        <span
          aria-hidden
          className={`status-dot ${syncState === "online" ? "status-dot--live" : ""}`}
          style={{ ["--dot" as string]: statusLine.color }}
        />
        {statusLine.text}
      </p>

      <form
        id="report-form"
        onSubmit={handleSubmit}
        noValidate
        className="mt-6"
      >
        <div className="glass-card p-4 min-[400px]:p-5">
          <p className="text-[13px] font-semibold uppercase tracking-[0.16em] text-muted">
            Ce s-a întâmplat
          </p>
          <div className="mt-5 space-y-6">
            <div>
              <Label
                htmlFor="report-title"
                aside={`${title.length}/${TITLE_LIMIT}`}
              >
                Titlu incident
              </Label>
              <div className="relative">
                <input
                  ref={titleInput}
                  id="report-title"
                  className="f-field pr-12"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="ex. Coadă blocată la Intrarea Principală"
                  maxLength={TITLE_LIMIT}
                  enterKeyHint="next"
                  autoComplete="off"
                  aria-invalid={titleError ? true : undefined}
                  aria-describedby={
                    titleError ? "report-title-error" : undefined
                  }
                  disabled={busy}
                />
                {title && (
                  <button
                    type="button"
                    onClick={() => {
                      setTitle("");
                      titleInput.current?.focus();
                    }}
                    aria-label="Șterge titlul"
                    className="absolute inset-y-0 right-1 grid w-11 place-items-center text-muted"
                  >
                    <span className="grid size-6 place-items-center rounded-full bg-white/15 text-ink">
                      <Icon path="M8 8l8 8M16 8l-8 8" className="size-3.5" />
                    </span>
                  </button>
                )}
              </div>
              {titleError && (
                <p
                  id="report-title-error"
                  role="alert"
                  className="mt-1.5 text-sm text-critical"
                >
                  {titleError}
                </p>
              )}
            </div>

            <fieldset>
              <legend className="w-full">
                <Label aside="Opțional">Categorie</Label>
              </legend>
              <div className="grid grid-cols-2 gap-2.5">
                {REPORT_CATEGORIES.map((item) => {
                  const selected = category === item.label;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      aria-pressed={selected}
                      disabled={busy}
                      onClick={() => setCategory(selected ? null : item.label)}
                      className="report-cat"
                      style={{ ["--cat" as string]: item.color }}
                    >
                      <span className="report-cat__icon" aria-hidden>
                        <Icon path={item.icon} />
                      </span>
                      <span className="min-w-0 flex-1 text-left leading-tight">
                        {item.label}
                      </span>
                      <span className="report-cat__dot" aria-hidden />
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div>
              <Label
                htmlFor="report-description"
                aside={`${description.length}/${DESCRIPTION_LIMIT}`}
              >
                Descriere
              </Label>
              <div className="relative">
                <textarea
                  id="report-description"
                  className={`f-field resize-none ${dictation.supported ? "pr-12" : ""}`}
                  rows={4}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Adaugă detalii suplimentare (locație, victime, urgență)…"
                  maxLength={DESCRIPTION_LIMIT}
                  disabled={busy}
                />
                {dictation.supported && (
                  <button
                    type="button"
                    onClick={
                      dictation.listening ? dictation.stop : dictation.start
                    }
                    disabled={busy || (!online && !dictation.listening)}
                    aria-pressed={dictation.listening}
                    aria-label={
                      dictation.listening
                        ? "Oprește dictarea"
                        : "Dictează descrierea"
                    }
                    className={`absolute bottom-2 right-2 grid size-10 place-items-center rounded-xl ${dictation.listening ? "report-mic-on bg-critical/20 text-critical" : "text-muted"}`}
                  >
                    <Icon path="M12 3a3 3 0 00-3 3v6a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3" />
                  </button>
                )}
              </div>
              <p
                className="mt-1.5 text-xs text-muted"
                role={dictation.error ? "alert" : undefined}
              >
                {dictation.error ??
                  (dictation.listening
                    ? "Te ascult… apasă din nou ca să oprești."
                    : "Ce vezi, unde exact, câți oameni, e cineva rănit, e nevoie de ajutor acum?")}
              </p>
            </div>

            <fieldset>
              <legend className="w-full">
                <Label aside="Opțional · AI-ul o reevaluează">
                  Cât de grav e
                </Label>
              </legend>
              <div className="grid grid-cols-4 gap-2">
                {SEVERITIES.map((item) => {
                  const selected = severity === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={selected}
                      disabled={busy}
                      onClick={() => chooseSeverity(item)}
                      className="report-cat justify-center! px-1! text-[13px]"
                      style={{ ["--cat" as string]: SEVERITY_COLOR[item] }}
                    >
                      {SEVERITY_LABEL[item]}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="space-y-4">
              <FuturisticSelect
                label="Unde s-a întâmplat"
                value={zoneId}
                onChange={(event) => chooseZone(event.target.value)}
                disabled={busy}
              >
                {ZONES.map((zone) => (
                  <option key={zone.id} value={zone.id}>
                    {zone.name}
                    {zone.id === team?.zoneId ? " · postul tău" : ""}
                  </option>
                ))}
              </FuturisticSelect>
              <LocationPicker
                zoneId={zoneId}
                position={position}
                onChange={choosePosition}
                disabled={busy}
              />
            </div>

            <div>
              <Label aside="Opțional">Poză</Label>
              <PhotoCapture
                file={fisier}
                onChange={choosePhoto}
                disabled={busy}
              />
            </div>

            <FuturisticSelect
              label="Departament sugerat"
              optional
              value={departmentId}
              onChange={(event) =>
                setDepartmentId(event.target.value as DepartmentId | "")
              }
              disabled={busy}
            >
              <option value="">Las AI-ul să aleagă</option>
              {DEPARTMENTS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </FuturisticSelect>
          </div>
        </div>
      </form>

      {/* Spațiu ca ultimul câmp să nu stea sub butonul fix. */}
      <div aria-hidden className="h-24" />

      {mounted &&
        createPortal(
          <div className="field-app field-portal">
            <div className="report-submit">
              <div className="mx-auto max-w-md px-4">
                {(failure || storeError) && !busy && (
                  <p
                    role="alert"
                    className="mb-2 rounded-xl border border-critical/40 bg-[rgb(20_8_10/0.92)] px-3 py-2 text-sm leading-snug backdrop-blur"
                  >
                    {failure
                      ? `Nu s-a trimis: ${failure} Datele au rămas în formular, poți încerca din nou.`
                      : storeError}
                  </p>
                )}
                <MagneticButton
                  type="submit"
                  form="report-form"
                  variant="primary"
                  block
                  disabled={busy}
                  strength={0.15}
                  className="report-submit__button"
                  aria-describedby="report-submit-hint"
                >
                  <span className="flex flex-col items-center leading-tight">
                    <span className="flex items-center gap-2 text-[17px] font-bold tracking-wide">
                      {busy
                        ? "SE TRIMITE…"
                        : online
                          ? "TRIMITE RAPORTUL ACUM"
                          : "SALVEAZĂ PE TELEFON"}
                      {!busy && (
                        <Icon path="M5 12h14M13 6l6 6-6 6" className="size-5" />
                      )}
                    </span>
                    <span
                      id="report-submit-hint"
                      className="mt-0.5 text-xs font-medium opacity-85"
                    >
                      {online
                        ? "Notifică imediat dispeceratul în timp real"
                        : "Pleacă singur când revine internetul"}
                    </span>
                  </span>
                </MagneticButton>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {mounted &&
        overlay &&
        createPortal(
          <div className="field-app field-portal">
            <SubmitOverlay state={overlay} onAnother={reset} />
          </div>,
          document.body,
        )}
    </main>
  );
}
