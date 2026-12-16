"use client";

import { useState, type FormEvent } from "react";
import { rankTeams } from "@/app/command-center/metrics";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { surfaceClass } from "@/components/ui/surface";
import { draftProblem, type DirectorDraft } from "@/lib/director";
import { useOpsEvents } from "@/lib/field/events";
import { useIncidents } from "@/lib/incident-store";
import { SEVERITY_LABEL, STATUS_LABEL, departmentName, zoneName } from "@/lib/labels";
import { DEPARTMENTS, TEAMS, ZONES } from "@/lib/mock-data";
import type { DepartmentId, Incident, IncidentStatus, Severity, Triage } from "@/lib/types";
import { ConfirmButton } from "./confirm-button";
import { DirectorGate } from "./director-gate";

/** Butonul „Gestionează” și, deschis, toate modificările directorului pentru un incident. */
export function DirectorPanel({ incident }: { incident: Incident }) {
  const [open, setOpen] = useState(false);
  if (!open) {
    return (
      <Button variant="secondary" block onClick={() => setOpen(true)} aria-expanded={false}>
        Gestionează incidentul
      </Button>
    );
  }
  return (
    <section aria-label="Gestionează incidentul" className={`${surfaceClass("card", "accent")} space-y-4 p-4`}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold text-fg">Gestionează incidentul</h3>
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)} aria-expanded>
          Închide
        </Button>
      </div>
      <DirectorGate>
        <DirectorForm incident={incident} onDone={() => setOpen(false)} />
      </DirectorGate>
    </section>
  );
}

function DirectorForm({ incident, onDone }: { incident: Incident; onDone: () => void }) {
  const { incidents, directorSave, directorDelete, error } = useIncidents();
  const { events } = useOpsEvents();
  // Formularul păstrează incidentul de la deschidere: dacă se schimbă între timp, salvarea e refuzată, nu suprascrie.
  const [base, setBase] = useState(incident);
  const [draft, setDraft] = useState<DirectorDraft>(() => draftOf(incident));
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const update = (changes: Partial<DirectorDraft>) => setDraft((current) => ({ ...current, ...changes }));
  const updateTriage = (changes: Partial<Triage>) =>
    setDraft((current) => ({ ...current, triage: current.triage && { ...current.triage, ...changes, source: "manual" } }));

  const { triage } = draft;
  const stale = incident.history.length !== base.history.length;
  const problem = draftProblem(draft);
  const unchanged = JSON.stringify(draft) === JSON.stringify(draftOf(base));
  const teamNeeded = draft.status === "aprobat" || draft.status === "in_lucru";
  const statuses = (Object.keys(STATUS_LABEL) as IncidentStatus[]).filter((status) =>
    triage ? status !== "raportat" : status === "raportat" || status === "rezolvat",
  );
  const teams = rankTeams({ ...incident, zoneId: draft.zoneId, triage }, TEAMS, ZONES, incidents, events);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (problem || unchanged || pending) return;
    setPending(true);
    setFailed(false);
    const saved = await directorSave(base, draft);
    setPending(false);
    if (saved) onDone();
    else setFailed(true);
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {stale && (
        <div role="status" className="space-y-2 rounded-[var(--radius-control)] border border-high/40 bg-high/[0.08] p-3 text-sm">
          <p className="text-fg">Incidentul s-a schimbat cât ai avut formularul deschis: {STATUS_LABEL[incident.status].toLowerCase()}.</p>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setBase(incident);
              setDraft(draftOf(incident));
            }}
          >
            Ia starea nouă
          </Button>
        </div>
      )}

      <SelectField
        label="Stare"
        value={draft.status}
        onChange={(status) => update({ status: status as IncidentStatus })}
        appearance="glass"
      >
        {statuses.map((status) => (
          <option key={status} value={status}>
            {STATUS_LABEL[status]}
          </option>
        ))}
      </SelectField>

      {teamNeeded && (
        <SelectField
          label="Echipa"
          value={draft.teamId ?? ""}
          // O echipă nouă încă nu a început: pornește de la „Trimis echipei”.
          onChange={(teamId) => update({ teamId, status: teamId === base.teamId ? draft.status : "aprobat" })}
          appearance="glass"
        >
          <option value="" disabled>
            Alege echipa
          </option>
          {teams.map(({ team, busy }) => (
            <option key={team.id} value={team.id}>
              {[team.name, zoneName(team.zoneId), busy ? "ocupată" : "liberă"].join(" · ")}
            </option>
          ))}
        </SelectField>
      )}

      {triage && (
        <>
          <Input label="Tipul incidentului" value={triage.type} maxLength={80} onChange={(event) => updateTriage({ type: event.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <SelectField label="Severitate" value={triage.severity} onChange={(severity) => updateTriage({ severity: severity as Severity })} appearance="glass">
              {(Object.keys(SEVERITY_LABEL) as Severity[]).map((severity) => (
                <option key={severity} value={severity}>
                  {SEVERITY_LABEL[severity]}
                </option>
              ))}
            </SelectField>
            <SelectField label="Departament" value={triage.departmentId} onChange={(id) => updateTriage({ departmentId: id as DepartmentId })} appearance="glass">
              {DEPARTMENTS.map(({ id }) => (
                <option key={id} value={id}>
                  {departmentName(id)}
                </option>
              ))}
            </SelectField>
          </div>
        </>
      )}

      <SelectField label="Zona" value={draft.zoneId} onChange={(zoneId) => update({ zoneId })} appearance="glass">
        {!ZONES.some((zone) => zone.id === draft.zoneId) && <option value={draft.zoneId}>{draft.zoneId}</option>}
        {ZONES.map((zone) => (
          <option key={zone.id} value={zone.id}>
            {zone.name}
          </option>
        ))}
      </SelectField>
      {incident.position && draft.zoneId !== base.zoneId && (
        <p className="text-sm text-fg-muted">Pinul exact se șterge, pentru că arăta un loc din zona veche.</p>
      )}

      <Textarea label="Descriere" value={draft.description} maxLength={1000} rows={3} onChange={(event) => update({ description: event.target.value })} />

      {problem && <p className="text-sm text-high">{problem}</p>}
      {failed && (
        <p role="alert" className="text-sm text-high">
          {error ?? "Modificarea nu s-a salvat. Încearcă din nou."}
        </p>
      )}
      <Button type="submit" variant="primary" block loading={pending} disabled={problem !== null || unchanged || stale}>
        Salvează modificările
      </Button>
      <ConfirmButton
        label="Șterge incidentul"
        question="Ștergi definitiv incidentul, cu tot istoricul lui? Nu se poate anula."
        confirm="Șterge definitiv"
        disabled={pending}
        onConfirm={async () => setFailed(!(await directorDelete([incident.id])))}
      />
    </form>
  );
}

function draftOf({ description, zoneId, triage, status, teamId }: Incident): DirectorDraft {
  return { description, zoneId, triage, status, teamId };
}
