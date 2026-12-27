import { incidentHref } from "@/lib/mobile";
import { useEffect, useRef } from "react";
import { incidentRef, type ReportStage, type SubmitResult } from "@/lib/field/sync";
import { MagneticButton, MagneticLink } from "../_components/ui/magnetic-button";

// Ecranul de după „Trimite”: încărcare până răspunde serverul, apoi rezultatul real.
// Verde („Raport trimis cu succes”) DOAR când serverul a confirmat insert-ul (result.delivered).
// Fără internet raportul stă în coada de pe telefon: îl arătăm separat, ca „salvat pe telefon”, nu ca primit.

export type OverlayState = { kind: "sending"; stage: ReportStage; online: boolean } | { kind: "result"; result: SubmitResult; hadPhoto: boolean };

function Spinner() {
  return (
    <svg viewBox="0 0 64 64" className="report-spinner size-20" aria-hidden>
      <circle cx="32" cy="32" r="26" fill="none" stroke="rgb(255 255 255 / 0.08)" strokeWidth="5" />
      <circle cx="32" cy="32" r="26" fill="none" stroke="var(--cyan)" strokeWidth="5" strokeLinecap="round" strokeDasharray="60 104" className="report-spinner__arc" />
    </svg>
  );
}

function ResultMark({ tone }: { tone: "done" | "pending" | "local" }) {
  const color = tone === "done" ? "var(--color-done)" : tone === "pending" ? "var(--color-high)" : "var(--color-muted)";
  return (
    <div className="report-mark relative grid size-28 place-items-center" style={{ ["--mark" as string]: color }} aria-hidden>
      <span className="report-mark__glow absolute rounded-full" />
      <svg viewBox="0 0 64 64" className="relative size-28">
        <circle cx="32" cy="32" r="27" fill="rgb(0 0 0 / 0.35)" stroke={color} strokeWidth="3.5" />
        {tone === "done" ? (
          <path d="M20 33l8 8 16-17" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" className="report-mark__check" />
        ) : (
          <path d="M32 18v15l9 6" fill="none" stroke={color} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" className="report-mark__check" />
        )}
      </svg>
    </div>
  );
}

export function SubmitOverlay({ state, onAnother }: { state: OverlayState; onAnother: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  const isResult = state.kind === "result";
  useEffect(() => {
    if (isResult) heading.current?.focus();
  }, [isResult]);

  if (state.kind === "sending") {
    return (
      <div className="report-overlay" role="dialog" aria-modal="true" aria-label="Se trimite raportul">
        <div className="flex flex-col items-center gap-5" role="status" aria-live="polite">
          <Spinner />
          <p className="text-lg font-semibold">Se trimite…</p>
          <p className="max-w-64 text-center text-sm leading-relaxed text-muted">
            {state.stage === "photo" ? "Se pregătește poza." : state.online ? "Așteptăm confirmarea Centrului de Comandă." : "Fără internet: se salvează pe telefon."}
          </p>
        </div>
      </div>
    );
  }

  const { result, hadPhoto } = state;
  const tone = result.delivered ? "done" : result.local ? "local" : "pending";
  const ref = incidentRef(result.id);

  return (
    <div className="report-overlay" role="dialog" aria-modal="true" aria-labelledby="report-result-title">
      <div className="flex w-full max-w-sm flex-col items-center px-6 text-center" aria-live="polite">
        <ResultMark tone={tone} />
        <h1 ref={heading} tabIndex={-1} id="report-result-title" className="report-rise mt-7 text-[1.75rem] font-bold leading-tight"
          style={{ outline: "none" }}>
          {tone === "done" ? (
            <>
              Raport trimis
              <br />
              cu succes
            </>
          ) : tone === "pending" ? (
            "Salvat pe telefon"
          ) : (
            "Salvat local (demo)"
          )}
        </h1>
        <p className="report-rise mt-3 text-[15px] leading-relaxed text-muted [animation-delay:60ms]">
          {tone === "done"
            ? `Centrul de Comandă l-a primit${hadPhoto ? ", cu poză" : ""}.`
            : tone === "pending"
              ? `Nu a ajuns încă la Centrul de Comandă. Raportul${hadPhoto ? " și poza" : ""} pleacă singure când revine internetul.`
              : "Supabase nu e configurat: raportul există doar în acest browser."}
        </p>
        <p
          className="report-rise mt-4 rounded-lg border px-3 py-1 font-mono text-xs font-semibold tracking-[0.18em] [animation-delay:120ms]"
          style={{ color: tone === "done" ? "var(--color-done)" : "var(--color-muted)", borderColor: tone === "done" ? "rgb(52 211 153 / 0.4)" : "rgb(255 255 255 / 0.15)" }}
        >
          REF&nbsp;&nbsp;{ref}
        </p>

        <div className="report-rise mt-9 w-full space-y-3 [animation-delay:180ms]">
          {result.delivered && (
            <MagneticLink href={incidentHref(result.id)} variant="primary" size="lg" block>
              Vezi incidentul
            </MagneticLink>
          )}
          <MagneticButton variant={result.delivered ? "secondary" : "primary"} size="lg" block onClick={onAnother}>
            Raportează alt incident
          </MagneticButton>
          <MagneticLink href={result.delivered ? "/field" : "/field/reports"} variant="ghost" block>
            {result.delivered ? "Înapoi acasă" : "Vezi rapoartele mele"}
          </MagneticLink>
        </div>
      </div>
    </div>
  );
}
