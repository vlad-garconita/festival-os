"use client";

import Link from "next/link";
import { useState } from "react";
import { IncidentPhoto } from "@/components/ui/incident-photo";
import { autoDispatchEvent } from "@/lib/dispatch/plan";
import { claimedBy, hasArrived, lastAnswer, useOpsEvents, type StaffAnswer, type WriteResult } from "@/lib/field/events";
import { useFieldSession } from "@/lib/field/session";
import { useFieldSync } from "@/lib/field/sync";
import { useIncidents } from "@/lib/incident-store";
import { SEVERITY_COLOR, SEVERITY_LABEL, departmentName, formatTime, teamName, zoneName } from "@/lib/labels";
import type { Incident } from "@/lib/types";
import { GlassCard } from "./ui/glass-card";
import { MagneticButton } from "./ui/magnetic-button";
import { AnimatedBadge, StatusIndicator } from "./ui/status-indicator";
import { useToast } from "./ui/toast";

export type TaskView = "assigned" | "available" | "done";

// Starea afișată, derivată din statusul din baza de date + răspunsurile echipei din jurnal.
type DisplayStatus = "available" | "assigned" | "in_progress" | "blocked" | "completed";

const DISPLAY: Record<DisplayStatus, { label: string; color: string; live: boolean; progress: number }> = {
  available: { label: "Disponibilă · de preluat", color: "var(--violet)", live: true, progress: 15 },
  assigned: { label: "Atribuită · de început", color: "var(--cyan)", live: true, progress: 33 },
  in_progress: { label: "În lucru", color: "var(--color-high)", live: true, progress: 66 },
  blocked: { label: "Blocată · echipa nu poate", color: "var(--color-critical)", live: false, progress: 33 },
  completed: { label: "Finalizată", color: "var(--color-done)", live: false, progress: 100 },
};

const ANSWER_PROBLEM = {
  pe_telefon: { tone: "warning", title: "Salvat pe telefon", description: "Încă nu îl vede nimeni. Pleacă singur când revine internetul." },
  respins: { tone: "error", title: "Răspunsul nu a fost acceptat", description: "Poate incidentul a fost șters între timp." },
  nesalvat: { tone: "error", title: "Nu s-a salvat", description: "Anunță prin stație și încearcă din nou." },
} as const;

function since(iso: string | undefined) {
  if (!iso) return null;
  const minutes = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return minutes < 1 ? "acum" : `acum ${minutes} min`;
}

export function TaskCard({ task, view = "assigned", compact = false }: { task: Incident; view?: TaskView; compact?: boolean }) {
  const { setTeamStatus, fresh } = useIncidents();
  const { events, add } = useOpsEvents();
  const { team, session, canRunTasks } = useFieldSession();
  const sync = useFieldSync();
  // Cât vedem doar copia de pe telefon, ne purtăm ca fără internet: sarcina poate fi deja a altcuiva.
  const online = sync.online && fresh;
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  const severity = task.triage?.severity;
  const accent = severity ? SEVERITY_COLOR[severity] : undefined;
  const myAnswer = team ? lastAnswer(events, task.id, team.id) : null;
  const arrived = team ? hasArrived(events, task.id, team.id) : false;
  const auto = autoDispatchEvent(events, task.id) !== undefined;
  const helpers = claimedBy(events, task.id).filter((id) => id !== task.teamId);
  // Sprijinul nu începe și nu închide intervenția în locul echipei principale, decât dacă ea a refuzat.
  const mainAnswer = task.teamId ? lastAnswer(events, task.id, task.teamId) : null;
  const leads = team !== null && (task.teamId === team.id || mainAnswer === "NU_POT" || mainAnswer === "OCUPAT");
  const promised = myAnswer === "POT" || myAnswer === "INTARIRI";
  const approvedAt = [...task.history].reverse().find((entry) => entry.status === "aprobat")?.at;

  const display: DisplayStatus =
    task.status === "rezolvat"
      ? "completed"
      : view === "available"
        ? "available"
        : myAnswer === "NU_POT" || myAnswer === "OCUPAT"
          ? "blocked"
          : task.status === "in_lucru"
            ? "in_progress"
            : "assigned";
  const step = DISPLAY[display];

  async function respond(answer: StaffAnswer, note?: string): Promise<WriteResult> {
    if (!team) return "nesalvat";
    return add({ incident_id: task.id, kind: "response", team_id: team.id, actor: session?.name ?? team.name, payload: { answer, note: note ?? null } });
  }

  async function run(label: string, action: () => Promise<boolean>, success: { title: string; description?: string }) {
    setBusy(label);
    const ok = await action();
    setBusy(null);
    if (ok) {
      toast({ tone: "success", ...success });
      if ("vibrate" in navigator) navigator.vibrate([12, 40, 12]);
    } else {
      toast({ tone: "error", title: "Nu s-a salvat", description: "Verifică conexiunea. Starea afișată e cea din baza de date." });
    }
  }

  /** Un răspuns care n-a plecat încă nu e văzut de nimeni: spunem asta, nu „managerul vede”. */
  async function answerWith(label: string, action: () => Promise<WriteResult>, sent: { title: string; description: string }) {
    setBusy(label);
    const result = await action();
    setBusy(null);
    toast(result === "trimis" ? { tone: "success", ...sent } : ANSWER_PROBLEM[result]);
    if (result === "trimis" && "vibrate" in navigator) navigator.vibrate([12, 40, 12]);
  }

  // Fără internet nu schimbăm starea incidentului (poate a fost mutat la altă echipă), doar anunțăm că venim.
  const promise = () => answerWith("start", () => respond("POT"), { title: "Răspuns trimis", description: "Centrul de comandă vede că vii." });

  const start = () =>
    run("start", async () => {
      const ok = await setTeamStatus(task.id, "in_lucru");
      if (ok) await respond("POT");
      return ok;
    }, { title: "Intervenție începută", description: "Centrul de comandă vede că ești pe drum." });

  const complete = () => run("complete", () => setTeamStatus(task.id, "rezolvat"), { title: "Sarcină finalizată", description: task.triage?.type ?? task.id });

  const decline = (answer: "NU_POT" | "OCUPAT") =>
    answerWith(answer, () => respond(answer), { title: answer === "OCUPAT" ? "Marcat: ocupat" : "Marcat: nu pot", description: "Managerul poate notifica următoarea echipă." });

  const reinforce = () => answerWith("intariri", () => respond("INTARIRI"), { title: "Întăriri cerute", description: "Managerul primește cererea și poate trimite valul următor." });

  const arrive = () => answerWith("sosit", () => respond("SOSIT"), { title: "Ai ajuns", description: "Managerul și centrul de comandă văd că echipa e la incident." });

  const claim = () =>
    answerWith(
      "claim",
      async () => {
        if (!team) return "nesalvat";
        const claimed = await add({ incident_id: task.id, kind: "claim", team_id: team.id, actor: session?.name ?? team.name, payload: {} });
        return claimed === "trimis" || claimed === "pe_telefon" ? respond("POT") : claimed;
      },
      { title: "Sarcină preluată", description: "Ești în echipa de sprijin pentru acest incident." },
    );

  return (
    <GlassCard depth="card" lift glow={accent} className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg font-bold leading-snug">{task.triage?.type ?? "Incident"}</h3>
          <p className="mt-0.5 text-sm text-muted">
            {zoneName(task.zoneId)}
            {task.triage && <> · {departmentName(task.triage.departmentId)}</>}
          </p>
        </div>
        {severity && accent && <AnimatedBadge color={accent}>{SEVERITY_LABEL[severity]}</AnimatedBadge>}
      </div>

      <div className="mt-3 flex items-center gap-3 text-xs font-semibold" style={{ color: step.color }}>
        <StatusIndicator color={step.color} label={step.label} live={step.live} className="shrink-0" />
        <div className="progress-track flex-1">
          <div className="progress-fill" style={{ width: `${step.progress}%`, background: step.color, boxShadow: `0 0 10px ${step.color}` }} />
        </div>
      </div>

      {!compact && (
        <>
          <p className="mt-3 leading-relaxed">{task.triage?.summary ?? task.description}</p>
          {task.photoUrl && <IncidentPhoto url={task.photoUrl} place={zoneName(task.zoneId)} />}

          <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 rounded-2xl border border-white/5 bg-black/20 p-3 text-xs">
            <div>
              <dt className="text-muted">Echipă atribuită</dt>
              <dd className="font-semibold">{teamName(task.teamId)}</dd>
            </div>
            <div>
              <dt className="text-muted">{auto ? "Trimis automat" : "Aprobat"}</dt>
              <dd className="font-semibold">{approvedAt ? `${formatTime(approvedAt)} · ${since(approvedAt)}` : "—"}</dd>
            </div>
            <div>
              <dt className="text-muted">Locație</dt>
              <dd className="font-semibold">{zoneName(task.zoneId)}</dd>
            </div>
            <div>
              <dt className="text-muted">Sprijin</dt>
              <dd className="font-semibold">{helpers.length ? helpers.map((id) => teamName(id)).join(", ") : "—"}</dd>
            </div>
          </dl>

          {task.triage && task.triage.actions.length > 0 && (
            <div className="mt-3 rounded-2xl border border-white/5 bg-black/20 p-3">
              <p className="eyebrow text-[12px]!">{task.triage.source === "manual" ? "Stabilit de manager" : auto ? "Recomandat de AI · trimis automat" : "Recomandat de AI · aprobat de manager"}</p>
              <ul className="mt-2 space-y-1.5 text-sm leading-relaxed">
                {task.triage.actions.map((action) => (
                  <li key={action} className="flex gap-2">
                    <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-[var(--cyan)] shadow-[0_0_8px_var(--cyan)]" />
                    {action}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {task.status !== "rezolvat" && !compact && !canRunTasks && (
        <p className="mt-4 text-xs leading-relaxed text-muted">Șeful de echipă acceptă, pornește și închide intervenția.</p>
      )}

      {task.status !== "rezolvat" && !compact && canRunTasks && (
        <div className="mt-4 space-y-2">
          {view === "available" && (
            <div className="grid grid-cols-[2fr_1fr] gap-2">
              <MagneticButton variant="primary" block onClick={claim} disabled={busy !== null}>
                {busy === "claim" ? "Se preia…" : "Preiau sarcina"}
              </MagneticButton>
              <MagneticButton variant="ghost" block onClick={() => decline("NU_POT")} disabled={busy !== null}>
                Nu pot
              </MagneticButton>
            </div>
          )}
          {view === "assigned" && !leads && (
            <>
              <p className="text-sm leading-relaxed text-muted">Ești sprijin. {teamName(task.teamId)} începe și închide intervenția.</p>
              {!arrived && (
                <MagneticButton variant="secondary" block onClick={arrive} disabled={busy !== null}>
                  {busy === "sosit" ? "Se salvează…" : "Am ajuns la incident"}
                </MagneticButton>
              )}
              <div className="grid grid-cols-2 gap-2">
                <MagneticButton variant="ghost" block onClick={() => decline("NU_POT")} disabled={busy !== null}>
                  Nu pot
                </MagneticButton>
                <MagneticButton variant="danger" block onClick={reinforce} disabled={busy !== null}>
                  Întăriri
                </MagneticButton>
              </div>
            </>
          )}
          {view === "assigned" && leads && task.status === "aprobat" && (
            <>
              {online ? (
                <MagneticButton variant="primary" block onClick={start} disabled={busy !== null}>
                  {busy === "start" ? "Se salvează…" : "Începe intervenția"}
                </MagneticButton>
              ) : promised ? (
                <MagneticButton variant="secondary" block onClick={arrive} disabled={busy !== null || arrived}>
                  {arrived ? "Ai marcat că ai ajuns" : "Am ajuns la incident"}
                </MagneticButton>
              ) : (
                <MagneticButton variant="primary" block onClick={promise} disabled={busy !== null}>
                  Anunță că venim
                </MagneticButton>
              )}
              {!online && <p className="text-xs leading-relaxed text-muted">Când revine internetul, apasă „Începe intervenția”.</p>}
              <div className="grid grid-cols-2 gap-2">
                <MagneticButton variant="ghost" block onClick={() => decline("NU_POT")} disabled={busy !== null}>
                  Nu pot
                </MagneticButton>
                <MagneticButton variant="ghost" block onClick={() => decline("OCUPAT")} disabled={busy !== null}>
                  Ocupat
                </MagneticButton>
              </div>
            </>
          )}
          {view === "assigned" && leads && task.status === "in_lucru" && !arrived && (
            <MagneticButton variant="secondary" block onClick={arrive} disabled={busy !== null}>
              {busy === "sosit" ? "Se salvează…" : "Am ajuns la incident"}
            </MagneticButton>
          )}
          {view === "assigned" && leads && task.status === "in_lucru" && (
            <div className="grid grid-cols-[2fr_1fr] gap-2">
              <MagneticButton variant="success" block onClick={complete} disabled={busy !== null || !online}>
                {busy === "complete" ? "Se salvează…" : "Finalizează"}
              </MagneticButton>
              <MagneticButton variant="danger" block onClick={reinforce} disabled={busy !== null}>
                Întăriri
              </MagneticButton>
              {!online && <p className="col-span-2 text-xs leading-relaxed text-muted">Finalizarea are nevoie de internet.</p>}
            </div>
          )}
        </div>
      )}
      {(task.status === "aprobat" || task.status === "in_lucru") && view !== "done" && !compact && (
        <Link href={`/field/call/${task.id}`} className="mbtn mbtn--ghost mbtn--block mt-2">
          Apel cu echipele trimise
        </Link>
      )}
    </GlassCard>
  );
}
