"use client";

import { callHref, incidentHref } from "@/lib/mobile";
import Link from "next/link";
import { useState } from "react";
import { autoDispatchEvent, dispatchStage, STAGE_LABEL } from "@/lib/dispatch/plan";
import { comparePriority, rankTeams } from "@/app/command-center/metrics";
import { useNow } from "@/app/command-center/use-now";
import type { AIIncidentAnalysis } from "@/lib/ai/schema";
import { lastAIFailure, latestAnalysis, useAIActions } from "@/lib/field/ai-actions";
import { declinedTeamIds, deliveredTo, eventsFor, reinforcementsRequested, useOpsEvents } from "@/lib/field/events";
import { useFieldSession } from "@/lib/field/session";
import { useIncidents } from "@/lib/incident-store";
import { escalationOf, managerTimeLeft } from "@/lib/hierarchy";
import { DEPARTMENTS, TEAMS, ZONES } from "@/lib/mock-data";
import { SEVERITY_LABEL, STATUS_LABEL, formatTime, teamName, zoneName } from "@/lib/labels";
import type { DepartmentId, Incident, Severity } from "@/lib/types";
import { GlassCard } from "../_components/ui/glass-card";
import { GlassDrawer } from "../_components/ui/glass-dialog";
import { FuturisticInput, FuturisticSelect, FuturisticTextarea } from "../_components/ui/fields";
import { MagneticButton } from "../_components/ui/magnetic-button";
import { AnimatedProgressBar } from "../_components/ui/progress";
import { StatusIndicator } from "../_components/ui/status-indicator";
import { useToast } from "../_components/ui/toast";
import { AnalysisPanel } from "./analysis-panel";

type Drawer = { kind: "modify" | "reject" | "manual" | "wave"; incident: Incident } | null;

export default function ManagerPage() {
  const { isManager, session, title } = useFieldSession();
  const { incidents } = useIncidents();
  const { events, mode } = useOpsEvents();
  const [drawer, setDrawer] = useState<Drawer>(null);

  if (!isManager) {
    return (
      <GlassCard depth="panel" className="p-5 text-sm leading-relaxed">
        <h1 className="font-sign text-3xl font-extrabold">Doar pentru manageri</h1>
        <p className="mt-2 text-muted">Ecranul de aprobare e pentru managerii de departament. Intră în tură cu rolul „Manager de departament”.</p>
      </GlassCard>
    );
  }

  // Rapoartele neanalizate nu au încă departament, așa că le văd toți managerii.
  const inScope = (incident: Incident) => !incident.triage || incident.triage.departmentId === session?.departmentId;
  const toAnalyze = incidents.filter((incident) => incident.status === "raportat" && inScope(incident));
  const toApprove = incidents.filter((incident) => incident.status === "analizat" && inScope(incident)).sort(comparePriority);
  const autoDispatched = incidents.filter(
    (incident) => (incident.status === "aprobat" || incident.status === "in_lucru") && inScope(incident) && autoDispatchEvent(events, incident.id),
  );
  const noCrew = incidents.filter(
    (incident) =>
      incident.status === "analizat" &&
      inScope(incident) &&
      events.some((event) => event.incident_id === incident.id && event.payload.decision === "AUTO_DISPATCH_FAILED"),
  );
  const toEscalate = incidents.filter(
    (incident) =>
      (incident.status === "aprobat" || incident.status === "in_lucru") &&
      inScope(incident) &&
      (declinedTeamIds(events, incident.id).length > 0 || reinforcementsRequested(events, incident.id)),
  );

  return (
    <main className="space-y-5">
      <div>
        <p className="eyebrow">{title}</p>
        <h1 className="mt-1 font-sign text-5xl font-extrabold leading-none text-holo">AI Incident Manager</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">Incidentele ridicate și critice pleacă automat la cea mai apropiată echipă potrivită: tu ești anunțat și poți interveni oricând. Cele medii și scăzute așteaptă decizia ta.</p>
      </div>

      {mode === "local" && (
        <p className="rounded-2xl border border-[rgb(255_176_74/0.35)] bg-[rgb(255_176_74/0.08)] px-4 py-3 text-xs leading-relaxed">
          Jurnalul operațional rulează local (tabela incident_events nu e încă în Supabase). Notificările și răspunsurile se văd doar în acest browser.
        </p>
      )}

      <Section title="De analizat" count={toAnalyze.length} empty="Niciun raport nou.">
        {toAnalyze.map((incident) => (
          <ReportedCard key={incident.id} incident={incident} onManual={() => setDrawer({ kind: "manual", incident })} />
        ))}
      </Section>

      <Section title="De aprobat" count={toApprove.length} empty="Nicio propunere în așteptare.">
        {toApprove.map((incident) => (
          <ApprovalCard
            key={incident.id}
            incident={incident}
            onModify={() => setDrawer({ kind: "modify", incident })}
            onReject={() => setDrawer({ kind: "reject", incident })}
          />
        ))}
      </Section>

      <Section title="Dispecerat automat" count={autoDispatched.length + noCrew.length} empty="Niciun incident ridicat sau critic în lucru.">
        {noCrew.map((incident) => (
          <GlassCard key={incident.id} depth="card" glow="var(--color-critical)" className="space-y-2 p-4">
            <IncidentHeader incident={incident} />
            <p role="alert" className="text-sm font-semibold text-[var(--color-critical)]">
              Nicio echipă eligibilă găsită automat. Alege manual o echipă la „De aprobat” sau cere sprijin din alt departament. Directorul a fost alertat.
            </p>
          </GlassCard>
        ))}
        {autoDispatched.map((incident) => (
          <AutoDispatchCard key={incident.id} incident={incident} onWave={() => setDrawer({ kind: "wave", incident })} />
        ))}
      </Section>

      <Section title="Escaladare" count={toEscalate.length} empty="Nicio echipă nu a refuzat sau cerut întăriri.">
        {toEscalate.map((incident) => (
          <EscalationCard key={incident.id} incident={incident} onWave={() => setDrawer({ kind: "wave", incident })} />
        ))}
      </Section>

      {drawer && <ManagerDrawer drawer={drawer} onClose={() => setDrawer(null)} />}
    </main>
  );
}

function Section({ title, count, empty, children }: { title: string; count: number; empty: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="flex items-baseline justify-between font-sign text-2xl font-bold">
        {title}
        <span className="font-sans text-sm font-semibold text-muted">{count}</span>
      </h2>
      {count === 0 ? <GlassCard className="p-4 text-sm text-muted">{empty}</GlassCard> : <div className="stagger space-y-4">{children}</div>}
    </section>
  );
}

function IncidentHeader({ incident }: { incident: Incident }) {
  return (
    <div>
      <p className="text-xs text-muted">
        {zoneName(incident.zoneId)} · {formatTime(incident.history[0].at)} · {STATUS_LABEL[incident.status]}
      </p>
      <p className="mt-1 leading-relaxed">{incident.description}</p>
      <Link href={incidentHref(incident.id)} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-[var(--cyan)]">
        Vezi locul pe hartă
      </Link>
      {incident.photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={incident.photoUrl} alt="Poza atașată la raport" className="mt-2 max-h-48 w-full rounded-xl object-cover" />
      )}
    </div>
  );
}

function ReportedCard({ incident, onManual }: { incident: Incident; onManual: () => void }) {
  const { runInitialTriage } = useAIActions();
  const { events } = useOpsEvents();
  const [running, setRunning] = useState(false);
  const failure = lastAIFailure(events, incident.id);

  async function run() {
    setRunning(true);
    await runInitialTriage(incident);
    setRunning(false);
  }

  return (
    <GlassCard depth="card" className="space-y-3 p-4">
      <IncidentHeader incident={incident} />
      {running && <AnimatedProgressBar value={null} label="AI analizează" />}
      {failure && !running && (
        <p role="alert" className="rounded-2xl border border-critical/40 bg-critical/10 px-3 py-2 text-sm">
          <strong>Analiza AI indisponibilă.</strong> {failure} Raportul e păstrat; poți continua manual.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <MagneticButton variant="primary" block onClick={run} disabled={running}>
          {running ? "Se analizează…" : failure ? "Reîncearcă AI" : "Analizează cu AI"}
        </MagneticButton>
        <MagneticButton variant="secondary" block onClick={onManual} disabled={running}>
          Triaj manual
        </MagneticButton>
      </div>
    </GlassCard>
  );
}

function ApprovalCard({ incident, onModify, onReject }: { incident: Incident; onModify: () => void; onReject: () => void }) {
  const { events } = useOpsEvents();
  const { approve } = useAIActions();
  const { incidents } = useIncidents();
  const now = useNow();
  const toast = useToast();
  const analysis = latestAnalysis(events, incident);
  const lastRun = eventsFor(events, incident.id).filter((e) => e.kind === "ai_analysis" && e.payload.ok).at(-1);
  // Managerul trimite doar echipele departamentului lui; pe celelalte le mută directorul.
  const department = incident.triage?.departmentId;
  const teams = rankTeams(incident, TEAMS, ZONES, incidents, events).filter((item) => item.team.departmentId === department);
  const recommended = teams.find((item) => item.team.id === analysis?.primary_staff?.id && !item.busy) ?? teams[0];
  const [chosenId, setChosenId] = useState<string | null>(null);
  const teamId = chosenId ?? recommended?.team.id ?? "";
  const escalation = now === null ? null : escalationOf(incident, incidents, events, now);
  const left = now === null ? null : managerTimeLeft(incident, now);
  const [busy, setBusy] = useState(false);

  async function onApprove() {
    if (!teamId) return;
    setBusy(true);
    const ok = await approve(incident, teamId, analysis);
    setBusy(false);
    toast(
      ok
        ? { tone: "success", title: "Aprobat", description: `${teamName(teamId)} a primit sarcina. Livrarea se confirmă când telefonul echipei o primește.` }
        : { tone: "error", title: "Aprobarea nu s-a salvat", description: "Poate altcineva a decis deja. Starea s-a actualizat." },
    );
  }

  return (
    <GlassCard depth="card" className="space-y-3 p-4">
      <IncidentHeader incident={incident} />
      {escalation ? (
        <p className="rounded-2xl border border-[rgb(255_176_74/0.35)] bg-[rgb(255_176_74/0.08)] px-3 py-2 text-sm font-semibold">
          Urcat la director. {escalation.label}. Poți decide în continuare.
        </p>
      ) : (
        left !== null && <p className="text-sm text-muted">Mai ai {Math.ceil(left / 1000)} s până urcă la director.</p>
      )}
      {analysis ? (
        <AnalysisPanel analysis={analysis} model={lastRun?.actor.replace("AI · ", "")} corrections={lastRun?.payload.corrections as string[] | undefined} />
      ) : (
        incident.triage && (
          <div className="rounded-2xl border border-white/10 bg-black/25 p-3 text-sm">
            <p className="font-bold">
              {incident.triage.type} · {SEVERITY_LABEL[incident.triage.severity]}
            </p>
            <p className="mt-1">{incident.triage.summary}</p>
            <p className="mt-1 text-xs text-muted">Sursă: {incident.triage.source === "manual" ? "triaj manual" : incident.triage.source}</p>
          </div>
        )
      )}
      <FuturisticSelect label="Echipa care primește sarcina" value={teamId} onChange={(event) => setChosenId(event.target.value)}>
        {teams.map(({ team, busy: occupied }) => (
          <option key={team.id} value={team.id}>
            {team.name} · {zoneName(team.zoneId)} · {occupied ? "ocupată" : "liberă"}
            {recommended?.team.id === team.id ? " · recomandată" : ""}
          </option>
        ))}
      </FuturisticSelect>
      <MagneticButton variant="success" size="lg" block onClick={onApprove} disabled={!teamId || busy}>
        {busy ? "Se aprobă…" : "Aprobă și trimite"}
      </MagneticButton>
      <div className="grid grid-cols-2 gap-2">
        <MagneticButton variant="secondary" block onClick={onModify} disabled={busy}>
          Modifică
        </MagneticButton>
        <MagneticButton variant="danger" block onClick={onReject} disabled={busy}>
          Respinge
        </MagneticButton>
      </div>
    </GlassCard>
  );
}

function AutoDispatchCard({ incident, onWave }: { incident: Incident; onWave: () => void }) {
  const { events } = useOpsEvents();
  const auto = autoDispatchEvent(events, incident.id);
  const stage = dispatchStage(incident, events);
  const reasons = (auto?.payload.reasons as string[] | undefined) ?? [];
  const support = (auto?.payload.support as { team_id: string }[] | undefined) ?? [];
  const pings = eventsFor(events, incident.id).filter((event) => event.kind === "ping");
  const severity = incident.triage?.severity;

  return (
    <GlassCard depth="card" glow={severity === "critica" ? "var(--color-critical)" : "var(--color-high)"} className="space-y-3 p-4">
      <IncidentHeader incident={incident} />
      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
        {severity && <span className="rounded-full border border-white/15 px-2.5 py-1">{SEVERITY_LABEL[severity]}</span>}
        <StatusIndicator color="var(--cyan)" live={incident.status !== "rezolvat"} label={STAGE_LABEL[stage]} />
        {auto && <span className="text-muted">trimis la {formatTime(auto.created_at)}, fără aprobare</span>}
      </div>
      <div className="rounded-2xl border border-white/5 bg-black/20 p-3 text-sm">
        <p>
          Echipa principală: <strong>{teamName(incident.teamId)}</strong>
        </p>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-muted">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
        {support.length > 0 && (
          <p className="mt-2">
            Sprijin: <strong>{support.map((item) => teamName(item.team_id)).join(", ")}</strong>
          </p>
        )}
      </div>
      {pings.length > 0 && (
        <ul className="space-y-1 text-xs">
          {pings.map((ping) => (
            <li key={ping.id} className="flex justify-between gap-2">
              <span>{teamName(ping.team_id)}</span>
              <StatusIndicator
                color={deliveredTo(events, ping.id) ? "var(--color-done)" : "var(--color-high)"}
                label={deliveredTo(events, ping.id) ? "alertă livrată" : "trimisă, neconfirmată"}
              />
            </li>
          ))}
        </ul>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Link href={callHref(incident.id)} className="mbtn mbtn--primary mbtn--block">
          Intră în apel
        </Link>
        <MagneticButton variant="secondary" block onClick={onWave}>
          Trimite întăriri
        </MagneticButton>
      </div>
    </GlassCard>
  );
}

function EscalationCard({ incident, onWave }: { incident: Incident; onWave: () => void }) {
  const { events } = useOpsEvents();
  const declined = declinedTeamIds(events, incident.id);
  const pings = eventsFor(events, incident.id).filter((event) => event.kind === "ping");

  return (
    <GlassCard depth="card" glow="var(--color-critical)" className="space-y-3 p-4">
      <IncidentHeader incident={incident} />
      <p className="text-sm">
        Echipa atribuită: <strong>{teamName(incident.teamId)}</strong>
        {declined.length > 0 && <> · Refuz: {declined.map((id) => teamName(id)).join(", ")}</>}
        {reinforcementsRequested(events, incident.id) && <> · Cerere de întăriri</>}
      </p>
      {pings.length > 0 && (
        <ul className="space-y-1 text-xs">
          {pings.map((ping) => (
            <li key={ping.id} className="flex justify-between gap-2">
              <span>
                {teamName(ping.team_id)} · val {String(ping.payload.wave ?? 1)}
              </span>
              <StatusIndicator
                color={deliveredTo(events, ping.id) ? "var(--color-done)" : "var(--color-high)"}
                label={deliveredTo(events, ping.id) ? "livrat" : "trimis, neconfirmat"}
              />
            </li>
          ))}
        </ul>
      )}
      <MagneticButton variant="primary" block onClick={onWave}>
        Valul următor de notificări
      </MagneticButton>
    </GlassCard>
  );
}

const SEVERITIES: Severity[] = ["critica", "ridicata", "medie", "scazuta"];

function ManagerDrawer({ drawer, onClose }: { drawer: NonNullable<Drawer>; onClose: () => void }) {
  const { runOverride, runWave, sendPings, saveManualTriage } = useAIActions();
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wave, setWave] = useState<AIIncidentAnalysis | null>(null);
  const [manual, setManual] = useState({ type: "", severity: "medie" as Severity, departmentId: "securitate" as DepartmentId });
  const { incident, kind } = drawer;

  const titles = {
    modify: "Modifică propunerea",
    reject: "Respinge propunerea",
    manual: "Triaj manual",
    wave: "Escaladare · valul următor",
  } as const;

  async function submit() {
    setBusy(true);
    setError(null);
    if (kind === "modify" || kind === "reject") {
      const result = await runOverride(incident, text, kind === "modify" ? "MODIFY" : "REJECT");
      setBusy(false);
      if (!result.ok) return setError(`${result.reason} Decizia ta e salvată în jurnal; poți aproba manual.`);
      toast({ tone: "success", title: "Propunere actualizată", description: "AI-ul a adaptat echipele și mesajul la decizia ta." });
      return onClose();
    }
    if (kind === "manual") {
      const ok = await saveManualTriage(incident, {
        type: manual.type.trim() || "Incident",
        severity: manual.severity,
        departmentId: manual.departmentId,
        summary: text.trim() || "Triaj manual al managerului.",
        actions: [text.trim() || "Intervenție conform deciziei managerului."],
      });
      setBusy(false);
      if (!ok) return setError("Triajul nu s-a salvat. Verifică conexiunea.");
      toast({ tone: "success", title: "Triaj salvat", description: "Acum poți alege echipa și aproba." });
      return onClose();
    }
    if (!wave) {
      const result = await runWave(incident, text.trim() || null);
      setBusy(false);
      if (!result.ok) return setError(result.reason);
      return setWave(result.analysis);
    }
    await sendPings(incident, wave, wave.ping_staff_ids, "reinforcement");
    setBusy(false);
    toast({ tone: "success", title: `Val ${wave.ping_wave} trimis`, description: "Echipele văd cererea la „Disponibile”." });
    onClose();
  }

  const needsText = kind === "modify" || kind === "reject";
  return (
    <GlassDrawer open title={titles[kind]} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-muted">
          {zoneName(incident.zoneId)} · {incident.description}
        </p>
        {kind === "manual" && (
          <>
            <FuturisticInput label="Tip incident" value={manual.type} onChange={(event) => setManual({ ...manual, type: event.target.value })} placeholder="ex. Aglomerație la intrare" maxLength={80} />
            <FuturisticSelect label="Severitate" value={manual.severity} onChange={(event) => setManual({ ...manual, severity: event.target.value as Severity })}>
              {SEVERITIES.map((item) => (
                <option key={item} value={item}>
                  {SEVERITY_LABEL[item]}
                </option>
              ))}
            </FuturisticSelect>
            <FuturisticSelect label="Departament" value={manual.departmentId} onChange={(event) => setManual({ ...manual, departmentId: event.target.value as DepartmentId })}>
              {DEPARTMENTS.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </FuturisticSelect>
          </>
        )}
        {wave ? (
          <AnalysisPanel analysis={wave} />
        ) : (
          <FuturisticTextarea
            label={
              kind === "wave"
                ? "Ce s-a schimbat în teren (opțional)"
                : kind === "manual"
                  ? "Ce trebuie făcut"
                  : kind === "reject"
                    ? "De ce respingi și ce trebuie făcut în schimb"
                    : "Cum modifici soluția"
            }
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={4}
            maxLength={1000}
          />
        )}
        {busy && <AnimatedProgressBar value={null} label="Se lucrează" />}
        {error && (
          <p role="alert" className="rounded-2xl border border-critical/40 bg-critical/10 px-3 py-2 text-sm">
            {error}
          </p>
        )}
        <MagneticButton
          variant="primary"
          size="lg"
          block
          onClick={submit}
          disabled={busy || (needsText && text.trim().length < 3) || (wave !== null && wave.ping_staff_ids.length === 0)}
        >
          {kind === "wave" ? (wave ? `Trimite valul ${wave.ping_wave}` : "Cere recomandarea AI") : kind === "manual" ? "Salvează triajul" : "Trimite la AI"}
        </MagneticButton>
      </div>
    </GlassDrawer>
  );
}
