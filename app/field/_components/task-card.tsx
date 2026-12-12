"use client";

import { Button } from "@/components/ui/button";
import { IncidentPhoto } from "@/components/ui/incident-photo";
import { useIncidents } from "@/lib/incident-store";
import { SEVERITY_COLOR, SEVERITY_LABEL, STATUS_LABEL, formatTime, zoneName } from "@/lib/labels";
import type { Incident } from "@/lib/types";

function approvedAt(incident: Incident) {
  return [...incident.history].reverse().find((entry) => entry.status === "aprobat")?.at ?? null;
}

export function TaskCard({ task, compact = false }: { task: Incident; compact?: boolean }) {
  const { setTeamStatus } = useIncidents();
  const severity = task.triage?.severity;
  const approved = approvedAt(task);

  return (
    <article
      className="rounded-lg border border-line bg-surface/80 p-4 shadow-sm"
      style={severity ? { borderLeft: `4px solid ${SEVERITY_COLOR[severity]}` } : undefined}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold leading-snug">{task.triage?.type ?? "Incident"}</h3>
          <p className="text-sm text-muted">
            {zoneName(task.zoneId)}
            {approved && <> · primit la {formatTime(approved)}</>}
          </p>
        </div>
        {severity && (
          <span className="shrink-0 rounded-full px-2.5 py-1 text-xs font-bold" style={{ color: SEVERITY_COLOR[severity], background: "var(--color-raised)" }}>
            {SEVERITY_LABEL[severity]}
          </span>
        )}
      </div>

      {!compact && (
        <>
          <p className="mt-3 leading-relaxed">{task.triage?.summary ?? task.description}</p>
          {task.photoUrl && <IncidentPhoto url={task.photoUrl} place={zoneName(task.zoneId)} />}
          {task.triage && task.triage.actions.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">Acțiuni recomandate de AI, aprobate de manager</p>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-relaxed marker:text-muted">
                {task.triage.actions.map((action) => (
                  <li key={action}>{action}</li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      <div className="mt-4">
        {task.status === "aprobat" && (
          <Button variant="action" onClick={() => setTeamStatus(task.id, "in_lucru")} className="transition-transform active:scale-[0.98]">
            Începe intervenția
          </Button>
        )}
        {task.status === "in_lucru" && (
          <Button variant="done" onClick={() => setTeamStatus(task.id, "rezolvat")} className="transition-transform active:scale-[0.98]">
            Marchează rezolvat
          </Button>
        )}
        {task.status === "rezolvat" && <p className="font-semibold text-done">✓ {STATUS_LABEL.rezolvat}</p>}
      </div>
    </article>
  );
}
