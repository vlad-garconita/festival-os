"use client";

import Link from "next/link";
import { useState } from "react";
import { rankTeams } from "@/app/command-center/metrics";
import { FestivalMap } from "@/components/map-3d/festival-map";
import { IncidentPhoto } from "@/components/ui/incident-photo";
import { braceletScans, scanReasonFor } from "@/lib/bracelets";
import { teamPing } from "@/lib/dispatch/ping";
import { dispatchedTeamIds, dispatchStage, STAGE_LABEL } from "@/lib/dispatch/plan";
import { adviceFor } from "@/lib/emergency-advice";
import { latestAnalysis, useAIActions } from "@/lib/field/ai-actions";
import { claimedBy, pingedTeamIds, useOpsEvents } from "@/lib/field/events";
import { useFieldSession } from "@/lib/field/session";
import { useIncidents } from "@/lib/incident-store";
import { SEVERITY_COLOR, SEVERITY_LABEL, departmentName, formatTime, teamName, zoneName } from "@/lib/labels";
import { TEAMS, ZONES } from "@/lib/mock-data";
import type { Incident } from "@/lib/types";
import { TaskCard } from "../../_components/task-card";
import { FuturisticSelect } from "../../_components/ui/fields";
import { GlassCard } from "../../_components/ui/glass-card";
import { MagneticButton } from "../../_components/ui/magnetic-button";
import { AnimatedBadge } from "../../_components/ui/status-indicator";
import { useToast } from "../../_components/ui/toast";

// Un singur incident, cu locul pe hartă și ce e de făcut. Aici duc alertele și notificările,
// indiferent de rol sau departament.
export function IncidentView({ incidentId }: { incidentId: string }) {
  const { incidents, loading } = useIncidents();
  const { events } = useOpsEvents();
  const { session, team, isManager } = useFieldSession();
  const incident = incidents.find((item) => item.id === incidentId);

  if (!incident) {
    return (
      <main>
        <GlassCard depth="card" className="p-5 leading-relaxed">
          {loading ? "Se încarcă incidentul…" : "Incidentul nu a ajuns încă pe acest telefon sau a fost șters."}
        </GlassCard>
      </main>
    );
  }

  const severity = incident.triage?.severity;
  const open = incident.status !== "rezolvat";
  const critical = open && severity === "critica";
  const advice = critical ? adviceFor(`${incident.description} ${incident.triage?.type ?? ""}`) : null;
  const sent = dispatchedTeamIds(events, incident);
  const scans = braceletScans(events, incident.id);
  const canScan = scanReasonFor(session?.departmentId) !== null;

  const mine = team !== null && (incident.teamId === team.id || claimedBy(events, incident.id).includes(team.id));
  const invited = team !== null && !mine && open && pingedTeamIds(events, incident.id).includes(team.id);
  const view = mine ? (open ? "assigned" : "done") : "available";

  return (
    <main className="space-y-4">
      <div>
        <div className="flex items-start justify-between gap-3">
          <h1 className="font-sign text-4xl font-extrabold leading-none">{incident.triage?.type ?? "Incident în analiză"}</h1>
          {severity && <AnimatedBadge color={SEVERITY_COLOR[severity]}>{SEVERITY_LABEL[severity]}</AnimatedBadge>}
        </div>
        <p className="mt-2 text-lg font-bold">{zoneName(incident.zoneId)}</p>
        <p className="text-sm text-muted">
          Raportat la {formatTime(incident.history[0].at)} de {incident.reportedBy}
        </p>
      </div>

      <div className="glass-panel relative aspect-[4/3] overflow-hidden">
        <FestivalMap
          key={incident.id}
          incidents={[incident]}
          selectedId={incident.id}
          onSelect={() => undefined}
          focusZoneId={team?.zoneId ?? null}
          variant="mobile"
        />
      </div>
      <p className="text-sm text-muted">
        {incident.position ? "Locul exact e marcat de cel care a raportat." : "Știm doar zona. Cel care a raportat nu a marcat locul exact."}
      </p>

      <GlassCard depth="card" className="space-y-3 p-4">
        <h2 className="font-bold">Ce s-a raportat</h2>
        <p className="leading-relaxed">{incident.description}</p>
        {incident.photoUrl && !mine && !invited && <IncidentPhoto url={incident.photoUrl} place={zoneName(incident.zoneId)} />}
      </GlassCard>

      {(mine || invited) && <TaskCard task={incident} view={view} />}

      {advice && (
        <GlassCard depth="card" glow="var(--color-critical)" className="p-4">
          <h2 className="font-bold">Până ajunge ajutorul: {advice.title.toLowerCase()}</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 leading-relaxed">
            {advice.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <a href="tel:112" className="mbtn mbtn--danger mbtn--block mt-4">
            Sună la 112
          </a>
        </GlassCard>
      )}

      <GlassCard depth="card" className="space-y-2 p-4">
        <h2 className="font-bold">Cine vine</h2>
        {sent.length === 0 ? (
          <p className={critical ? "font-semibold text-[var(--color-critical)]" : "text-muted"}>Nicio echipă trimisă încă.</p>
        ) : (
          <ul className="space-y-1">
            {sent.map((id) => (
              <li key={id} className="flex justify-between gap-3">
                <span className="font-semibold">{teamName(id)}</span>
                <span className="text-sm text-muted">{departmentName(TEAMS.find((item) => item.id === id)?.departmentId ?? "securitate")}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-sm text-muted">{STAGE_LABEL[dispatchStage(incident, events)]}</p>
        {!mine && !invited && incident.triage && incident.triage.actions.length > 0 && (
          <>
            <h2 className="pt-2 font-bold">Ce are de făcut echipa</h2>
            <ul className="list-disc space-y-1 pl-5 leading-relaxed">
              {incident.triage.actions.map((action) => (
                <li key={action}>{action}</li>
              ))}
            </ul>
          </>
        )}
      </GlassCard>

      {(scans.length > 0 || (canScan && open)) && (
        <GlassCard depth="card" className="space-y-3 p-4">
          <h2 className="font-bold">Persoana implicată</h2>
          {scans.map((scan) => (
            <p key={`${scan.code}-${scan.reason}`}>
              Brățara {scan.code}, scanată la {formatTime(scan.at)} din motiv {scan.reason === "medical" ? "medical" : "de securitate"}
            </p>
          ))}
          {canScan && open && (
            <Link href={`/field/scan?incident=${encodeURIComponent(incident.id)}`} className="mbtn mbtn--secondary mbtn--block">
              Scanează brățara
            </Link>
          )}
        </GlassCard>
      )}

      {isManager && open && incident.triage && <SendTeam incident={incident} sent={sent} />}
    </main>
  );
}

// Managerul trimite o echipă din departamentul lui, și la incidentele altui departament.
function SendTeam({ incident, sent }: { incident: Incident; sent: string[] }) {
  const { session, signature } = useFieldSession();
  const { incidents } = useIncidents();
  const { events, add } = useOpsEvents();
  const { approve } = useAIActions();
  const toast = useToast();
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const teams = rankTeams(incident, TEAMS, ZONES, incidents).filter((item) => item.team.departmentId === session?.departmentId && !sent.includes(item.team.id));
  const teamId = teams.find((item) => item.team.id === chosenId)?.team.id ?? teams[0]?.team.id;
  const ownDepartment = incident.triage?.departmentId === session?.departmentId;

  async function send() {
    if (!teamId || !incident.triage) return;
    setBusy(true);
    const analysis = latestAnalysis(events, incident);
    // Echipa principală vine din departamentul incidentului; celelalte merg ca sprijin.
    const asMain = incident.status === "analizat" && ownDepartment;
    const ok = asMain ? await approve(incident, teamId, analysis) : true;
    if (ok && !asMain) await add(teamPing(incident, teamId, signature, "reinforcement"));
    setBusy(false);
    toast(
      ok
        ? { tone: "success", title: "Echipă trimisă", description: teamName(teamId) }
        : { tone: "error", title: "Nu s-a salvat", description: "Poate altcineva a decis deja. Starea s-a actualizat." },
    );
  }

  return (
    <GlassCard depth="card" className="space-y-3 p-4">
      <h2 className="font-bold">Trimite o echipă de la {departmentName(session?.departmentId ?? "securitate")}</h2>
      {teams.length === 0 ? (
        <p className="text-sm text-muted">Toate echipele tale sunt deja la acest incident.</p>
      ) : (
        <>
          <FuturisticSelect label="Echipa" value={teamId} onChange={(event) => setChosenId(event.target.value)}>
            {teams.map(({ team, busy: occupied }) => (
              <option key={team.id} value={team.id}>
                {team.name} · {zoneName(team.zoneId)} · {occupied ? "ocupată" : "liberă"}
              </option>
            ))}
          </FuturisticSelect>
          <MagneticButton variant="success" size="lg" block onClick={send} disabled={busy}>
            {busy ? "Se trimite…" : "Trimite echipa"}
          </MagneticButton>
        </>
      )}
      {ownDepartment && incident.status === "analizat" && (
        <Link href="/field/manager" className="mbtn mbtn--ghost mbtn--block">
          Modifică sau respinge analiza
        </Link>
      )}
    </GlassCard>
  );
}
