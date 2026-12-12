"use client";

import Link from "next/link";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/select-field";
import { useFieldSession } from "@/lib/field/session";
import { useFieldSync, type SubmitResult } from "@/lib/field/sync";
import { ZONES } from "@/lib/mock-data";
import { zoneName } from "@/lib/labels";

// Categoria e doar un indiciu pentru AI și pentru manager; clasificarea finală o face AI-ul,
// iar decizia o ia managerul. Până există câmp separat în tipuri, intră în descriere.
const CATEGORIES = [
  "Securitate",
  "Medical",
  "Aglomerație",
  "Tehnic",
  "Infrastructură",
  "Logistică",
  "Acces și bilete",
  "Curățenie",
  "Vreme",
  "Altceva",
];

const MAX_PHOTO_SIDE = 1280;

// Micșorează poza înainte s-o păstrăm, ca să încapă ușor în IndexedDB când ești offline.
function readPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("Poza nu a putut fi citită"));
      image.onload = () => {
        const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(image.width * scale);
        canvas.height = Math.round(image.height * scale);
        canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.75));
      };
      image.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function ReportForm() {
  const { session, team } = useFieldSession();
  const { submitReport, online } = useFieldSync();
  const [category, setCategory] = useState<string | null>(null);
  const [zoneId, setZoneId] = useState(team?.zoneId ?? ZONES[0].id);
  const [description, setDescription] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  async function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setPhotoError(null);
    try {
      setPhoto(await readPhoto(file));
    } catch {
      setPhotoError("Poza nu a putut fi încărcată. Încearcă alta.");
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!description.trim() || sending) return;
    setSending(true);
    try {
      const text = description.trim();
      const submitted = await submitReport({
        description: category ? `${category}: ${text}` : text,
        zoneId,
        photoUrl: photo,
        reportedBy: `${session?.name ?? "Personal"} (${team?.name ?? "teren"})`,
      });
      setResult(submitted);
    } finally {
      setSending(false);
    }
  }

  function reset() {
    setResult(null);
    setCategory(null);
    setDescription("");
    setPhoto(null);
  }

  if (result) {
    return (
      <main className="flex min-h-[60dvh] flex-col justify-center" aria-live="polite">
        <div
          className="grid size-16 place-items-center rounded-full text-3xl font-bold text-night"
          style={{ background: result.delivered ? "var(--color-done)" : "var(--color-high)" }}
          aria-hidden
        >
          {result.delivered ? "✓" : "↓"}
        </div>
        <h1 className="mt-5 font-sign text-4xl font-bold leading-tight">
          {result.delivered ? "Raport trimis" : "Salvat pe telefon"}
        </h1>
        <p className="mt-3 leading-relaxed text-muted">
          {result.delivered
            ? "A ajuns în centrul de comandă. AI-ul îl analizează și propune ce e de făcut, iar managerul decide."
            : "Nu ai conexiune, așa că raportul a rămas pe telefon. Pleacă singur când revine netul. Până atunci, centrul de comandă nu îl vede."}
        </p>
        <p className="mt-2 text-sm text-muted">Referință: {result.id}</p>
        <div className="mt-8 space-y-3">
          <Button variant="action" onClick={reset}>
            Raportează altceva
          </Button>
          <Link href="/field/reports" className="block py-3 text-center font-semibold text-muted">
            Vezi rapoartele mele
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main>
      <h1 className="font-sign text-4xl font-bold">Raportează incident</h1>
      <p className="mt-1 text-sm text-muted">
        {online ? "Se trimite imediat la centrul de comandă." : "Ești offline: raportul rămâne pe telefon până revine netul."}
      </p>

      <form onSubmit={submit} className="mt-6 space-y-6">
        <fieldset>
          <legend className="text-sm text-muted">Ce s-a întâmplat? (opțional)</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {CATEGORIES.map((item) => {
              const selected = category === item;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => setCategory(selected ? null : item)}
                  className={`min-h-11 rounded-full border px-4 text-sm font-semibold transition-colors active:scale-95 ${
                    selected ? "border-ink bg-ink text-night" : "border-line bg-surface text-ink"
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </fieldset>

        <SelectField label="Unde?" value={zoneId} onChange={setZoneId}>
          {ZONES.map((zone) => (
            <option key={zone.id} value={zone.id}>
              {zone.name}
              {zone.id === team?.zoneId ? " (postul tău)" : ""}
            </option>
          ))}
        </SelectField>

        <label className="block text-sm">
          <span className="text-muted">Descriere</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            required
            rows={4}
            placeholder="Ce vezi, câți oameni sunt implicați, e cineva rănit?"
            className="mt-1 w-full rounded border border-line bg-raised px-3 py-3 text-base leading-relaxed text-ink"
          />
        </label>

        <div>
          <p className="text-sm text-muted">Poză (opțional)</p>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            onChange={choosePhoto}
            className="sr-only"
            aria-label="Fă o poză sau alege din galerie"
          />
          {photo ? (
            <div className="mt-2 flex items-center gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- poza e locală (data URL), nu are sens next/image */}
              <img src={photo} alt="Poza atașată raportului" className="size-24 rounded object-cover" />
              <div className="space-y-2 text-sm font-semibold">
                <button type="button" onClick={() => fileInput.current?.click()} className="block text-ink">
                  Schimbă poza
                </button>
                <button type="button" onClick={() => setPhoto(null)} className="block text-critical">
                  Șterge poza
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="mt-2 flex min-h-14 w-full items-center justify-center gap-2 rounded border border-dashed border-line bg-surface font-semibold"
            >
              📷 Fă o poză sau alege din galerie
            </button>
          )}
          {photoError && <p className="mt-2 text-sm text-critical">{photoError}</p>}
        </div>

        <Button type="submit" variant="action" disabled={!description.trim() || sending}>
          {sending ? "Se trimite…" : online ? "Trimite raportul" : "Salvează pe telefon"}
        </Button>
        <p className="text-center text-xs leading-relaxed text-muted">
          Locația raportului: {zoneName(zoneId)}. AI-ul doar recomandă; decizia o ia managerul.
        </p>
      </form>
    </main>
  );
}
