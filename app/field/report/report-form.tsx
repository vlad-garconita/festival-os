"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import { useFieldSession } from "@/lib/field/session";
import { useIncidents } from "@/lib/incident-store";
import { useFieldSync, type IncidentReport, type ReportStage, type SubmitResult } from "@/lib/field/sync";
import { nearestZone } from "@/components/map-3d/layout";
import { DEPARTMENTS, MAP_SIZE, ZONES } from "@/lib/mock-data";
import { SEVERITY_COLOR, SEVERITY_LABEL } from "@/lib/labels";
import type { DepartmentId, MapPosition, Severity } from "@/lib/types";
import { GlassCard } from "../_components/ui/glass-card";
import { FuturisticInput, FuturisticSelect, FuturisticTextarea } from "../_components/ui/fields";
import { MagneticButton, MagneticLink } from "../_components/ui/magnetic-button";
import { AnimatedProgressBar } from "../_components/ui/progress";
import { StatusIndicator } from "../_components/ui/status-indicator";
import { LocationPicker } from "./location-picker";
import { PhotoCapture } from "./photo-capture";

// Categoria și severitatea sunt indicii pentru AI și pentru manager.
// Clasificarea finală o face AI-ul, decizia o ia managerul.
const CATEGORIES = ["Securitate", "Medical", "Aglomerație", "Tehnic", "Infrastructură", "Logistică", "Acces și bilete", "Curățenie", "Vreme", "Altceva"];
const SEVERITIES: Severity[] = ["scazuta", "medie", "ridicata", "critica"];

// Codul QR lipit într-un loc deschide /field/report?x=50&y=58, cu pinul deja pus.
function positionFromLink(): MapPosition | null {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  if (!params.get("x") || !params.get("y")) return null;
  const x = Number(params.get("x"));
  const y = Number(params.get("y"));
  return x >= 0 && x <= MAP_SIZE.width && y >= 0 && y <= MAP_SIZE.depth ? { x, y } : null;
}

type Phase = { kind: "editing" } | { kind: "submitting"; stage: ReportStage } | { kind: "done"; result: SubmitResult; hadPhoto: boolean } | { kind: "failed"; message: string };

function Section({ index, title, children }: { index: number; title: string; children: ReactNode }) {
  return (
    <GlassCard depth="card" className="p-5">
      <p className="eyebrow">
        <span className="text-[var(--cyan)]">0{index}</span> · {title}
      </p>
      <div className="mt-4 space-y-5">{children}</div>
    </GlassCard>
  );
}

export function ReportForm() {
  const { team } = useFieldSession();
  const { reportIncident, online } = useFieldSync();
  const { error: storeError } = useIncidents();

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [severity, setSeverity] = useState<Severity | null>(null);
  const [departmentId, setDepartmentId] = useState<DepartmentId | "">("");
  const [position, setPosition] = useState(positionFromLink);
  const [zoneId, setZoneId] = useState(position ? nearestZone(position).id : (team?.zoneId ?? ZONES[0].id));
  const [fisier, setFisier] = useState<File | null>(null);
  const [touched, setTouched] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "editing" });

  const submitting = phase.kind === "submitting";
  const titleError = touched && !title.trim() ? "Scrie pe scurt ce s-a întâmplat." : null;
  const descriptionError = touched && !description.trim() ? "Descrie situația în câteva cuvinte." : null;

  function choosePosition(next: MapPosition | null) {
    setPosition(next);
    if (next) setZoneId(nearestZone(next).id);
  }

  function chooseZone(next: string) {
    setZoneId(next);
    setPosition(null);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (!title.trim() || !description.trim() || submitting) return;

    const raport: IncidentReport = {
      title,
      category,
      description,
      severity,
      departmentId: departmentId || null,
      zoneId,
      position,
    };

    setPhase({ kind: "submitting", stage: fisier ? "photo" : "sending" });
    try {
      const result = await reportIncident(raport, fisier, (stage) => setPhase({ kind: "submitting", stage }));
      setPhase({ kind: "done", result, hadPhoto: fisier !== null });
    } catch (error) {
      setPhase({ kind: "failed", message: error instanceof Error ? error.message : "Raportul nu a putut fi trimis." });
    }
  }

  function reset() {
    setTitle("");
    setCategory(null);
    setDescription("");
    setSeverity(null);
    setDepartmentId("");
    setPosition(null);
    setFisier(null);
    setTouched(false);
    setPhase({ kind: "editing" });
  }

  if (phase.kind === "done") {
    const { result, hadPhoto } = phase;
    const color = result.delivered ? "var(--color-done)" : result.local ? "var(--color-medium)" : "var(--color-high)";
    return (
      <main className="page-enter flex min-h-[70dvh] flex-col justify-center" aria-live="polite">
        <GlassCard depth="panel" className="p-6 text-center">
          <div
            className="pop-in mx-auto grid size-20 place-items-center rounded-full text-4xl font-bold text-night"
            style={{ background: color, boxShadow: `0 0 50px -6px ${color}` }}
            aria-hidden
          >
            {result.delivered ? "✓" : result.local ? "•" : "↓"}
          </div>
          <h1 className="mt-6 font-sign text-4xl font-extrabold">{result.delivered ? "Raport trimis" : result.local ? "Salvat local (demo)" : "Salvat pe telefon"}</h1>
          <p className="mt-3 leading-relaxed text-muted">
            {result.delivered
              ? `Serverul a confirmat raportul${hadPhoto ? " și poza" : ""}. AI-ul îl analizează acum. Dacă e grav, trimite imediat o echipă; altfel decide managerul.`
              : result.local
                ? "Aplicația rulează fără server (Supabase neconfigurat): raportul există doar în acest browser."
                : `Nu ai conexiune, așa că raportul${hadPhoto ? " și poza" : ""} au rămas pe telefon. Pleacă automat când revine netul. Până atunci, centrul de comandă nu le vede.`}
          </p>
          {storeError && <p role="alert" className="mt-3 text-sm text-high">{storeError}</p>}
          <p className="mt-3 font-mono text-xs text-muted">REF {result.id.slice(0, 8).toUpperCase()}</p>
        </GlassCard>
        <div className="mt-6 space-y-3">
          {result.delivered && (
            <MagneticLink href={`/field/incident/${result.id}`} variant="primary" size="lg" block>
              Vezi cine vine și ce faci până atunci
            </MagneticLink>
          )}
          <MagneticButton variant={result.delivered ? "secondary" : "primary"} size="lg" block onClick={reset}>
            Raportează altceva
          </MagneticButton>
          <MagneticLink href="/field/reports" variant="ghost" block>
            Vezi rapoartele mele
          </MagneticLink>
        </div>
      </main>
    );
  }

  return (
    <main className="page-enter">
      <p className="eyebrow">Incident nou</p>
      <h1 className="mt-1 font-sign text-5xl font-extrabold leading-none text-holo">Raportează</h1>
      <div className="mt-3 text-sm text-muted">
        <StatusIndicator
          live
          color={online ? "var(--color-done)" : "var(--color-high)"}
          label={online ? "Se trimite imediat la centrul de comandă" : "Offline: raportul rămâne pe telefon până revine netul"}
        />
      </div>

      <form onSubmit={handleSubmit} noValidate className="stagger mt-6 space-y-4">
        <Section index={1} title="Ce s-a întâmplat">
          <FuturisticInput
            label="Titlu"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="ex. Coadă blocată la Intrarea Principală"
            maxLength={80}
            enterKeyHint="next"
            error={titleError}
            disabled={submitting}
          />
          <fieldset>
            <legend className="flex w-full items-baseline justify-between text-sm font-semibold">
              Categorie <span className="text-xs font-normal text-muted">opțional</span>
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {CATEGORIES.map((item) => (
                <button
                  key={item}
                  type="button"
                  className="chip"
                  aria-pressed={category === item}
                  disabled={submitting}
                  onClick={() => setCategory(category === item ? null : item)}
                >
                  {item}
                </button>
              ))}
            </div>
          </fieldset>
          <FuturisticTextarea
            label="Descriere"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={4}
            placeholder="Ce vezi, câți oameni sunt implicați, e cineva rănit?"
            error={descriptionError}
            disabled={submitting}
          />
        </Section>

        <Section index={2} title="Cât de grav și cine se ocupă">
          <fieldset>
            <legend className="flex w-full items-baseline justify-between text-sm font-semibold">
              Severitate estimată <span className="text-xs font-normal text-muted">opțional · AI-ul o reevaluează</span>
            </legend>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {SEVERITIES.map((item) => {
                const selected = severity === item;
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={selected}
                    disabled={submitting}
                    onClick={() => setSeverity(selected ? null : item)}
                    className="chip px-1! text-xs"
                    style={
                      selected
                        ? { borderColor: SEVERITY_COLOR[item], color: SEVERITY_COLOR[item], background: `color-mix(in oklab, ${SEVERITY_COLOR[item]} 15%, transparent)`, boxShadow: `0 0 20px -6px ${SEVERITY_COLOR[item]}` }
                        : undefined
                    }
                  >
                    {SEVERITY_LABEL[item]}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <FuturisticSelect
            label="Departament sugerat"
            optional
            value={departmentId}
            onChange={(event) => setDepartmentId(event.target.value as DepartmentId | "")}
            disabled={submitting}
          >
            <option value="">Las AI-ul să aleagă</option>
            {DEPARTMENTS.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </FuturisticSelect>
        </Section>

        <Section index={3} title="Unde">
          <FuturisticSelect label="Zona" value={zoneId} onChange={(event) => chooseZone(event.target.value)} disabled={submitting}>
            {ZONES.map((zone) => (
              <option key={zone.id} value={zone.id}>
                {zone.name}
                {zone.id === team?.zoneId ? " · postul tău" : ""}
              </option>
            ))}
          </FuturisticSelect>
          <LocationPicker zoneId={zoneId} position={position} onChange={choosePosition} disabled={submitting} />
        </Section>

        <Section index={4} title="Poză">
          <PhotoCapture file={fisier} onChange={setFisier} disabled={submitting} />
        </Section>

        <div className="space-y-3 pt-2">
          {submitting && (
            <div aria-live="polite" className="space-y-2">
              <AnimatedProgressBar value={null} label="Se trimite raportul" />
              <p className="text-center text-sm text-muted">{phase.stage === "photo" ? "Se pregătește poza…" : online ? "Se trimite…" : "Se salvează pe telefon…"}</p>
            </div>
          )}
          {phase.kind === "failed" && (
            <p role="alert" className="rounded-2xl border border-critical/40 bg-critical/10 px-4 py-3 text-sm">
              Nu s-a trimis: {phase.message}
            </p>
          )}
          <MagneticButton type="submit" variant="primary" size="lg" block disabled={submitting} className="neon-ring">
            {submitting ? "Se trimite…" : online ? "Trimite raportul" : "Salvează pe telefon"}
          </MagneticButton>
          <p className="text-center text-xs leading-relaxed text-muted">Dacă e grav, cea mai apropiată echipă pleacă imediat. În rest, decide managerul.</p>
        </div>
      </form>
    </main>
  );
}
