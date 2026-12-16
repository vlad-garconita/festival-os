"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { validatePhoto } from "@/lib/field/photo";

interface PhotoCaptureProps {
  file: File | null;
  onChange: (file: File | null) => void;
  disabled?: boolean;
}

function formatSize(bytes: number) {
  return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

// Două inputuri native ascunse:
// - „Fă o poză”: capture="environment" cere camera din spate pe telefoanele care o suportă (e un indiciu, nu o garanție);
// - „Din galerie”: fără capture, ca utilizatorul să poată alege o poză existentă (pe Android, capture deschide direct camera).
export function PhotoCapture({ file, onChange, disabled = false }: PhotoCaptureProps) {
  const cameraInput = useRef<HTMLInputElement>(null);
  const galleryInput = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Previzualizarea urmează fișierul primit (ales acum sau restaurat din ciorna salvată pe telefon)
  // și se eliberează când se schimbă, se șterge sau pleci din pagină.
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview({ file, url }); // eslint-disable-line react-hooks/set-state-in-effect -- URL-ul blob există doar în browser
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const shown = preview && preview.file === file ? preview : null;

  function select(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null;
    event.target.value = ""; // permite alegerea aceleiași poze din nou
    if (!selected) return;
    const problem = validatePhoto(selected);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    onChange(selected);
  }

  function remove() {
    setError(null);
    onChange(null);
  }

  return (
    <div>
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" onChange={select} className="sr-only" tabIndex={-1} aria-hidden />
      <input ref={galleryInput} type="file" accept="image/*" onChange={select} className="sr-only" tabIndex={-1} aria-hidden />

      {shown ? (
        <div className="glass-card overflow-hidden p-2">
          <div className="relative overflow-hidden rounded-[14px]">
            {/* eslint-disable-next-line @next/next/no-img-element -- previzualizare locală (blob URL), next/image nu se aplică */}
            <img src={shown.url} alt="Poza atașată incidentului" className="pop-in max-h-72 w-full object-cover" />
            <span className="absolute left-3 top-3 inline-flex items-center gap-2 rounded-full bg-black/60 px-3 py-1 text-xs font-bold text-done backdrop-blur">
              <span aria-hidden className="status-dot" style={{ ["--dot" as string]: "var(--color-done)" }} />
              Poză pregătită pentru trimitere
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 px-2 pt-3 pb-1">
            <p className="min-w-0 truncate text-xs text-muted">
              {file?.name || "poză"} · {file ? formatSize(file.size) : ""}
            </p>
            <div className="flex shrink-0 gap-1">
              <button type="button" disabled={disabled} onClick={() => cameraInput.current?.click()} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-ink">
                Refă
              </button>
              <button type="button" disabled={disabled} onClick={remove} className="min-h-11 rounded-xl px-3 text-sm font-semibold text-critical">
                Șterge
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-[1.4fr_1fr] gap-3">
          <button
            type="button"
            disabled={disabled}
            onClick={() => cameraInput.current?.click()}
            className="glass-card lift group flex min-h-28 flex-col items-center justify-center gap-2 border-dashed! border-[rgb(57_230_255/0.35)]! text-center active:scale-[0.98]"
          >
            <span className="grid size-12 place-items-center rounded-2xl bg-[rgb(57_230_255/0.12)] text-[var(--cyan)] shadow-[0_0_24px_-6px_var(--cyan)]">
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                <circle cx="12" cy="13" r="3.5" />
              </svg>
            </span>
            <span className="text-sm font-bold">Fă o poză</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => galleryInput.current?.click()}
            className="glass-card lift flex min-h-28 flex-col items-center justify-center gap-2 text-center active:scale-[0.98]"
          >
            <span className="grid size-12 place-items-center rounded-2xl bg-white/5 text-muted">
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <rect x="3" y="4" width="18" height="16" rx="2" />
                <circle cx="9" cy="10" r="2" />
                <path d="M21 16l-5-5-9 9" />
              </svg>
            </span>
            <span className="text-sm font-bold">Din galerie</span>
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-critical">
          {error}
        </p>
      )}
    </div>
  );
}
