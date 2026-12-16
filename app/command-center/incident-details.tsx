"use client";

import { IncidentCallPanel } from "@/components/call/incident-call-panel";
import { useState } from "react";
import { DirectorPanel } from "@/components/director/director-panel";
import { Button } from "@/components/ui/button";
import { IncidentPhoto } from "@/components/ui/incident-photo";
import { SelectField } from "@/components/ui/select-field";
import { StatusDot } from "@/components/ui/status-dot";
import { surfaceClass } from "@/components/ui/surface";
import { TEAMS, ZONES } from "@/lib/mock-data";
import {
  HISTORY_LABEL,
  SEVERITY_COLOR,
  SEVERITY_LABEL,
  departmentName,
  formatTime,
  teamName,
  zoneName,
} from "@/lib/labels";
import { teamPing } from "@/lib/dispatch/ping";
import { METERS_PER_UNIT } from "@/lib/geo";
import { MANAGER_TITLE, ROLE_LABEL, escalationOf, managerTimeLeft } from "@/lib/hierarchy";
import { currentWave, declinedTeamIds, pingedTeamIds, useOpsEvents } from "@/lib/field/events";
import type { Incident } from "@/lib/types";
import { useIncidents } from "@/lib/incident-store";
import { ManualTriage } from "./manual-triage";
import { rankTeams, recommendTeam, type TeamCandidate, type TeamRecommendation } from "./metrics";
import { useNow } from "./use-now";

/** Distanța pe hartă, în metri, rotunjită la 10 m. */
function distanceText(distance: number | null, short = false): string | null {
  if (distance === null) return null;
  if (distance < 0.5) return "aceeași zonă";
  const meters = Math.round((distance * METERS_PER_UNIT) / 10) * 10;
  return short ? `${meters} m` : `la ${meters} m`;
}

function optionLabel(candidate: TeamCandidate, recommendedId: string | null): string {
  const parts = [candidate.team.name, zoneName(candidate.team.zoneId), candidate.busy ? "ocupată" : "liberă"];
  const distance = distanceText(candidate.distance, true);
  if (distance) parts.push(distance);
  const label = parts.join(" · ");
  return candidate.team.id === recommendedId ? `${label} (recomandată)` : label;
}

// Directorul cere sprijin unei echipe din alt departament. Șeful ei răspunde din „Disponibile”.
function ReinforcementForm({ incident, candidates }: { incident: Incident; candidates: TeamCandidate[] }) {
  const { events, add } = useOpsEvents();
  const [teamId, setTeamId] = useState("");
  const pinged = pingedTeamIds(events, incident.id);
  const declined = declinedTeamIds(events, incident.id);
  const waiting = pinged.filter((id) => id !== incident.teamId && !declined.includes(id));
  const free = candidates.filter((candidate) => !candidate.busy && !pinged.includes(candidate.team.id));
  const selected = free.some((candidate) => candidate.team.id === teamId) ? teamId : (free[0]?.team.id ?? "");

  async function send() {
    if (!selected) return;
    await add({
      incident_id: incident.id,
      kind: "ping",
      team_id: selected,
      actor: ROLE_LABEL.director,
      payload: {
        role: "reinforcement",
        wave: currentWave(events, incident.id) + 1,
        message: `${incident.triage?.type ?? "Incident"}, ${zoneName(incident.zoneId)}. Directorul cere sprijinul echipei tale.`,
        alert_intensity: incident.triage?.severity === "critica" ? "MAX_EMERGENCY_OVERRIDE" : "NORMAL",
      },
    });
  }

  return (
    <div className="mt-3 space-y-3">
      {waiting.length > 0 && (
        <p>Sprijin cerut, se așteaptă răspunsul: {waiting.map((id) => teamName(id)).join(", ")}.</p>
      )}
      {free.length === 0 ? (
        <p>Nu mai există echipe libere în alte departamente.</p>
      ) : (
        <>
          <SelectField label="Echipă din alt departament" value={selected} onChange={setTeamId}>
            {free.map((candidate) => (
              <option key={candidate.team.id} value={candidate.team.id}>
                {`${optionLabel(candidate, null)} · ${departmentName(candidate.team.departmentId)}`}
              </option>
            ))}
          </SelectField>
          <Button variant="decision" onClick={() => void send()}>
            Cere sprijin
          </Button>
        </>
      )}
    </div>
  );
}

export function IncidentDetails({ incident }: { incident: Incident }) {
  const { approve, incidents } = useIncidents();
  const { events, add } = useOpsEvents();
  const now = useNow();
  const escalation = now === null ? null : escalationOf(incident, incidents, events, now);
  const timeLeft = now === null ? null : managerTimeLeft(incident, now);
  const { triage } = incident;
  // Violetul marchează doar ce vine de la AI; analiza managerului rămâne neutră.
  const fromAI = triage?.source !== "manual";
  const ranked = rankTeams(incident, TEAMS, ZONES, incidents, events);
  const recommendation = recommendTeam(incident, TEAMS, ZONES, incidents, events);
  // Se reține doar alegerea manuală a managerului. Până la ea, echipa aleasă urmează recomandarea
  // curentă, care se poate schimba în timp real (analiza sosește, o echipă devine ocupată).
  const [manualTeamId, setManualTeamId] = useState<string | null>(null);
  const manualIsValid = manualTeamId !== null && ranked.some((candidate) => candidate.team.id === manualTeamId);
  const teamId = (manualIsValid ? manualTeamId : null) ?? recommendation?.teamId ?? "";
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const inDepartment = ranked.filter((candidate) => candidate.inDepartment);
  const otherDepartments = ranked.filter((candidate) => !candidate.inDepartment);
  const chosen = ranked.find((candidate) => candidate.team.id === teamId) ?? null;

  async function handleApprove() {
    if (!teamId || pending) return;
    setPending(true);
    setFailed(false);
    const saved = await approve(incident.id, teamId);
    if (saved) {
      await add({
        incident_id: incident.id,
        kind: "manager_decision",
        team_id: teamId,
        actor: ROLE_LABEL.director,
        payload: { decision: "APPROVE", team_id: teamId, escalation: escalation?.reason ?? null },
      });
      await add(teamPing(incident, teamId, ROLE_LABEL.director, "assigned"));
    }
    setPending(false);
    if (!saved) setFailed(true);
  }

  return (
    <div className="space-y-5 p-5">
      <div>
        <h2 className="font-sign text-3xl font-bold tracking-wide text-fg">{triage?.type ?? "Incident nou"}</h2>
        <p className="mt-1 text-sm text-fg-muted">
          {zoneName(incident.zoneId)}, raportat de {incident.reportedBy.toLowerCase()}
        </p>
        <p className="mt-3 leading-relaxed text-fg">{incident.description}</p>
        {incident.photoUrl && (
          <div className="[&_img]:rounded-[var(--radius-card)] [&_img]:border [&_img]:border-hairline [&_img]:bg-white/[0.03]">
            <IncidentPhoto url={incident.photoUrl} place={zoneName(incident.zoneId)} />
          </div>
        )}
      </div>

      {triage ? (
        <div className={`${surfaceClass("card", fromAI ? "ai" : null)} p-4`}>
          <h3 className={`flex items-center gap-2 font-semibold ${fromAI ? "text-ai-text" : "text-fg"}`}>
            <StatusDot tone={fromAI ? "ai" : "accent"} />
            {triage.source === "manual" ? "Analiza managerului" : "Recomandarea AI"}
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-fg-muted">{triage.summary}</p>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-[var(--radius-control)] border border-hairline bg-white/[0.03] px-3 py-2">
              <dt className="text-xs text-fg-subtle">Severitate</dt>
              <dd className="font-semibold" style={{ color: SEVERITY_COLOR[triage.severity] }}>
                {SEVERITY_LABEL[triage.severity]}
              </dd>
            </div>
            <div className="rounded-[var(--radius-control)] border border-hairline bg-white/[0.03] px-3 py-2">
              <dt className="text-xs text-fg-subtle">Departament</dt>
              <dd className="font-semibold text-fg">{departmentName(triage.departmentId)}</dd>
            </div>
          </dl>
          <ul className="mt-4 space-y-1.5 text-sm leading-relaxed text-fg">
            {triage.actions.map((action) => (
              <li key={action} className="flex gap-2.5">
                <span aria-hidden className={`mt-2 size-1.5 shrink-0 rounded-full ${fromAI ? "bg-ai" : "bg-accent"}`} />
                <span>{action}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : incident.status === "raportat" ? (
        <ManualTriage incident={incident} />
      ) : (
        <p className="text-sm text-fg-muted">Analiza lipsește.</p>
      )}

      {escalation && (
        <div role="status" className="rounded-lg border border-high/40 bg-high/10 p-3 text-sm leading-relaxed">
          <p className="font-semibold text-high">Urcat la director</p>
          <p className="mt-1 text-fg-muted">{escalation.label}.</p>
          {escalation.reason === "fara_echipe" && <ReinforcementForm incident={incident} candidates={otherDepartments} />}
        </div>
      )}
      {!escalation && triage && timeLeft !== null && (
        <p className="text-sm text-muted">
          Decide {MANAGER_TITLE[triage.departmentId]}. Urcă la tine în {Math.ceil(timeLeft / 1000)} s, dar poți aproba și acum.
        </p>
      )}

      <IncidentCallPanel incident={incident} />

      {incident.status === "analizat" && triage ? (
        <form
          className={`${surfaceClass("card", "accent")} space-y-3 p-4`}
          onSubmit={(event) => {
            event.preventDefault();
            void handleApprove();
          }}
        >
          <p className="flex items-center gap-2 text-sm font-semibold text-accent">
            <StatusDot tone="accent" />
            Decizia ta
          </p>
          <TeamRecommendationNote
            recommendation={recommendation}
            candidates={inDepartment}
            departmentLabel={departmentName(triage.departmentId)}
            incidentZone={zoneName(incident.zoneId)}
            freeElsewhere={otherDepartments.filter((candidate) => !candidate.busy).length}
          />

          <SelectField label="Echipa care intervine" value={teamId} onChange={setManualTeamId} appearance="glass">
            {!recommendation && (
              <option value="" disabled>
                Alege echipa
              </option>
            )}
            {inDepartment.length > 0 && (
              <optgroup label={`Departamentul propus: ${departmentName(triage.departmentId)}`}>
                {inDepartment.map((candidate) => (
                  <option key={candidate.team.id} value={candidate.team.id}>
                    {optionLabel(candidate, recommendation?.teamId ?? null)}
                  </option>
                ))}
              </optgroup>
            )}
            {otherDepartments.length > 0 && (
              <optgroup label="Alte departamente">
                {otherDepartments.map((candidate) => (
                  <option key={candidate.team.id} value={candidate.team.id}>
                    {optionLabel(candidate, null)}
                  </option>
                ))}
              </optgroup>
            )}
          </SelectField>

          {chosen && chosen.team.id !== recommendation?.teamId && (
            <ul role="status" className="space-y-1 text-sm text-fg-muted">
              {recommendation && <li>Ai ales altă echipă decât cea recomandată ({teamName(recommendation.teamId)}).</li>}
              {chosen.busy && <li className="text-high">Echipa aleasă are deja o intervenție în curs.</li>}
              {!chosen.inDepartment && (
                <li>Echipa aleasă nu face parte din departamentul propus de AI ({departmentName(triage.departmentId)}).</li>
              )}
            </ul>
          )}

          <Button type="submit" variant="decision" size="lg" block disabled={!teamId} loading={pending}>
            {pending ? "Se trimite…" : "Aprobă și trimite echipa"}
          </Button>
          <p className="text-xs text-fg-subtle">Echipa pleacă după aprobarea ta. Doar incidentele noi, ridicate sau critice, pleacă automat.</p>
          {failed && (
            <p role="alert" className="text-sm text-high">
              Aprobarea nu s-a salvat. Încearcă din nou.
            </p>
          )}
        </form>
      ) : (
        incident.teamId && (
          <p className={`${surfaceClass("card", "accent")} flex items-center gap-2.5 px-4 py-3 text-sm`}>
            <StatusDot tone="accent" />
            <span>
              <span className="text-fg-muted">Echipa: </span>
              <span className="font-semibold text-fg">{teamName(incident.teamId)}</span>
            </span>
          </p>
        )
      )}

      <DirectorPanel incident={incident} />

      <div>
        <h3 className="font-semibold text-fg">Istoric</h3>
        <ol className="mt-3 space-y-2.5 border-l border-hairline-strong pl-4 text-sm">
          {incident.history.map((entry, index) => (
            <li key={index} className="relative flex gap-3">
              <span
                aria-hidden
                className={`absolute -left-[1.3125rem] top-1.5 size-2 rounded-full ring-2 ring-bg ${
                  index === incident.history.length - 1 ? "bg-accent shadow-[0_0_10px_var(--color-accent)]" : "bg-fg-subtle"
                }`}
              />
              <time dateTime={entry.at} className="tabular-nums text-fg-subtle">
                {formatTime(entry.at)}
              </time>
              <span className="text-fg">
                {HISTORY_LABEL[entry.status]}
                <span className="text-fg-muted"> de {entry.actor}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

const NOTE_WARNING =
  "rounded-[var(--radius-control)] border border-high/40 bg-high/[0.08] p-3 text-sm leading-relaxed shadow-[inset_0_1px_0_rgb(255_255_255/0.05)]";

interface TeamRecommendationNoteProps {
  recommendation: TeamRecommendation | null;
  /** echipele departamentului propus, ordonate (libere și apropiate primele) */
  candidates: TeamCandidate[];
  departmentLabel: string;
  incidentZone: string;
  /** echipe libere din celelalte departamente */
  freeElsewhere: number;
}

function TeamRecommendationNote({
  recommendation,
  candidates,
  departmentLabel,
  incidentZone,
  freeElsewhere,
}: TeamRecommendationNoteProps) {
  const elsewhere =
    freeElsewhere === 0
      ? "Nu există echipe libere nici în alte departamente."
      : `${freeElsewhere === 1 ? "1 echipă liberă" : `${freeElsewhere} echipe libere`} în alte departamente.`;

  if (!recommendation) {
    return (
      <div role="note" className={NOTE_WARNING}>
        <p className="font-semibold text-high">Nicio echipă în departamentul {departmentLabel}</p>
        <p className="mt-1 text-fg-muted">Alege manual o echipă. {elsewhere}</p>
      </div>
    );
  }

  const team = candidates.find((candidate) => candidate.team.id === recommendation.teamId)?.team;
  const free = candidates.filter((candidate) => !candidate.busy).length;
  const distance = distanceText(recommendation.distance);
  const where = distance === "aceeași zonă" ? `în aceeași zonă cu incidentul (${incidentZone})` : distance ? `${distance} de ${incidentZone}` : "distanța nu se poate calcula (zonă necunoscută)";

  if (recommendation.busy) {
    return (
      <div role="note" className={NOTE_WARNING}>
        <p className="font-semibold text-high">Nicio echipă liberă în {departmentLabel}</p>
        <p className="mt-1 text-fg-muted">
          {candidates.length === 1 ? "Singura echipă" : `Toate cele ${candidates.length} echipe`} din departament{" "}
          {candidates.length === 1 ? "are" : "au"} deja o intervenție. Propunerea este cea mai apropiată,{" "}
          <span className="font-semibold text-fg">{team?.name}</span> ({where}), care ar prelua încă o sarcină.{" "}
          {elsewhere}
        </p>
      </div>
    );
  }

  return (
    <div
      role="note"
      className="rounded-[var(--radius-control)] border border-accent/35 bg-accent/[0.07] p-3 text-sm leading-relaxed shadow-[inset_0_1px_0_rgb(255_255_255/0.06)]"
    >
      <p className="flex items-center gap-2 font-semibold text-fg">
        <StatusDot tone="done" />
        Recomandată: {team?.name}
      </p>
      <ul className="mt-1 space-y-0.5 text-fg-muted">
        <li>
          <span className="text-done">Liberă</span>
          {free === 1
            ? ` · singura echipă liberă din ${departmentLabel}`
            : ` · cea mai apropiată dintre cele ${free} echipe libere din ${departmentLabel}`}
        </li>
        <li>
          Poziție: {team ? zoneName(team.zoneId) : "necunoscută"}, {where}
        </li>
      </ul>
    </div>
  );
}
