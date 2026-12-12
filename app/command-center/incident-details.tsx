"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { IncidentPhoto } from "@/components/ui/incident-photo";
import { SelectField } from "@/components/ui/select-field";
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
import { MANAGER_TITLE, ROLE_LABEL, escalationOf, managerTimeLeft } from "@/lib/hierarchy";
import { currentWave, declinedTeamIds, pingedTeamIds, useOpsEvents } from "@/lib/field/events";
import type { Incident } from "@/lib/types";
import { useIncidents } from "@/lib/incident-store";
import { rankTeams, recommendTeam, type TeamCandidate, type TeamRecommendation } from "./metrics";
import { useNow } from "./use-now";

/** Distanța în unitățile hărții, rotunjită; textul nu pretinde metri. */
function distanceText(distance: number | null, short = false): string | null {
  if (distance === null) return null;
  if (distance < 0.5) return "aceeași zonă";
  const units = Math.round(distance);
  return short ? `${units} u.` : `la ${units} unități de hartă`;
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
  const ranked = rankTeams(incident, TEAMS, ZONES, incidents);
  const recommendation = recommendTeam(incident, TEAMS, ZONES, incidents);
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
    }
    setPending(false);
    if (!saved) setFailed(true);
  }

  return (
    <div className="space-y-6 p-5">
      <div>
        <h2 className="font-sign text-3xl font-bold">{triage?.type ?? "Incident nou"}</h2>
        <p className="mt-1 text-sm text-muted">
          {zoneName(incident.zoneId)}, raportat de {incident.reportedBy.toLowerCase()}
        </p>
        <p className="mt-3 leading-relaxed">{incident.description}</p>
        {incident.photoUrl && <IncidentPhoto url={incident.photoUrl} place={zoneName(incident.zoneId)} />}
      </div>

      {triage ? (
        <div>
          <h3 className="font-semibold">Recomandarea AI</h3>
          <p className="mt-1 text-sm leading-relaxed text-muted">{triage.summary}</p>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-muted">Severitate</dt>
              <dd className="font-semibold" style={{ color: SEVERITY_COLOR[triage.severity] }}>
                {SEVERITY_LABEL[triage.severity]}
              </dd>
            </div>
            <div>
              <dt className="text-muted">Departament</dt>
              <dd className="font-semibold">{departmentName(triage.departmentId)}</dd>
            </div>
          </dl>
          <ul className="mt-4 list-disc space-y-1.5 pl-5 text-sm leading-relaxed marker:text-muted">
            {triage.actions.map((action) => (
              <li key={action}>{action}</li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-muted">AI-ul analizează raportarea.</p>
      )}

      {escalation && (
        <div role="status" className="rounded border border-gold/50 p-3 text-sm leading-relaxed">
          <p className="font-semibold text-gold">Urcat la director</p>
          <p className="mt-1 text-muted">{escalation.label}.</p>
          {escalation.reason === "fara_echipe" && <ReinforcementForm incident={incident} candidates={otherDepartments} />}
        </div>
      )}
      {!escalation && triage && timeLeft !== null && (
        <p className="text-sm text-muted">
          Decide {MANAGER_TITLE[triage.departmentId]}. Urcă la tine în {Math.ceil(timeLeft / 1000)} s, dar poți aproba și acum.
        </p>
      )}

      {incident.status === "analizat" && triage ? (
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            void handleApprove();
          }}
        >
          <TeamRecommendationNote
            recommendation={recommendation}
            candidates={inDepartment}
            departmentLabel={departmentName(triage.departmentId)}
            incidentZone={zoneName(incident.zoneId)}
            freeElsewhere={otherDepartments.filter((candidate) => !candidate.busy).length}
          />

          <SelectField label="Echipa care intervine" value={teamId} onChange={setManualTeamId}>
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
            <ul role="status" className="space-y-1 text-sm text-muted">
              {recommendation && <li>Ai ales altă echipă decât cea recomandată ({teamName(recommendation.teamId)}).</li>}
              {chosen.busy && <li className="text-high">Echipa aleasă are deja o intervenție în curs.</li>}
              {!chosen.inDepartment && (
                <li>Echipa aleasă nu face parte din departamentul propus de AI ({departmentName(triage.departmentId)}).</li>
              )}
            </ul>
          )}

          <Button type="submit" variant="decision" disabled={!teamId || pending} aria-busy={pending}>
            {pending ? "Se trimite…" : "Aprobă și trimite echipa"}
          </Button>
          <p className="text-xs text-muted">Recomandarea nu se aplică singură: echipa pleacă doar după aprobarea ta.</p>
          {failed && (
            <p role="alert" className="text-sm text-high">
              Aprobarea nu s-a salvat. Încearcă din nou.
            </p>
          )}
        </form>
      ) : (
        incident.teamId && (
          <p className="text-sm">
            <span className="text-muted">Echipa: </span>
            <span className="font-semibold">{teamName(incident.teamId)}</span>
          </p>
        )
      )}

      <div>
        <h3 className="font-semibold">Istoric</h3>
        <ol className="mt-2 space-y-1.5 text-sm">
          {incident.history.map((entry) => (
            <li key={entry.status} className="flex gap-3">
              <time dateTime={entry.at} className="tabular-nums text-muted">
                {formatTime(entry.at)}
              </time>
              <span>
                {HISTORY_LABEL[entry.status]}
                <span className="text-muted"> de {entry.actor}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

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
      <div role="note" className="rounded border border-high/40 bg-high/10 p-3 text-sm leading-relaxed">
        <p className="font-semibold text-high">Nicio echipă în departamentul {departmentLabel}</p>
        <p className="mt-1 text-muted">Alege manual o echipă. {elsewhere}</p>
      </div>
    );
  }

  const team = candidates.find((candidate) => candidate.team.id === recommendation.teamId)?.team;
  const free = candidates.filter((candidate) => !candidate.busy).length;
  const distance = distanceText(recommendation.distance);
  const where = distance === "aceeași zonă" ? `în aceeași zonă cu incidentul (${incidentZone})` : distance ? `${distance} de ${incidentZone}` : "distanța nu se poate calcula (zonă necunoscută)";

  if (recommendation.busy) {
    return (
      <div role="note" className="rounded border border-high/40 bg-high/10 p-3 text-sm leading-relaxed">
        <p className="font-semibold text-high">Nicio echipă liberă în {departmentLabel}</p>
        <p className="mt-1 text-muted">
          {candidates.length === 1 ? "Singura echipă" : `Toate cele ${candidates.length} echipe`} din departament{" "}
          {candidates.length === 1 ? "are" : "au"} deja o intervenție. Propunerea este cea mai apropiată,{" "}
          <span className="font-semibold text-ink">{team?.name}</span> ({where}), care ar prelua încă o sarcină.{" "}
          {elsewhere}
        </p>
      </div>
    );
  }

  return (
    <div role="note" className="rounded border border-line bg-raised/60 p-3 text-sm leading-relaxed">
      <p className="flex items-center gap-2 font-semibold">
        <span aria-hidden className="size-2 rounded-full bg-done" />
        Recomandată: {team?.name}
      </p>
      <ul className="mt-1 space-y-0.5 text-muted">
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
