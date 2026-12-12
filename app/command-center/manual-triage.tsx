"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { surfaceClass } from "@/components/ui/surface";
import { DEPARTMENTS } from "@/lib/mock-data";
import { SEVERITY_LABEL } from "@/lib/labels";
import type { DepartmentId, Incident, Severity, Triage } from "@/lib/types";
import { useIncidents } from "@/lib/incident-store";

// Aceleași limite ca validarea din baza de date (incidents_triage_shape).
const MAX_TYPE = 80;
const MAX_SUMMARY = 600;
const MAX_ACTIONS = 10;
const SEVERITIES = Object.keys(SEVERITY_LABEL) as Severity[];

function actionLines(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * Analiza făcută de manager când AI-ul nu a răspuns (sau nu e conectat).
 * Doar salvează analiza: incidentul trece în „Așteaptă aprobare”, iar echipa se aprobă separat.
 */
export function ManualTriage({ incident }: { incident: Incident }) {
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-fg-muted">AI-ul analizează raportarea. Dacă durează, o poți analiza tu.</p>
        <Button variant="primary" block onClick={() => setOpen(true)} aria-expanded={false}>
          Analizează manual
        </Button>
      </div>
    );
  }

  // Formularul are starea lui: la „Renunță” se demontează, deci la redeschidere pornește de la valorile implicite.
  return <ManualTriageForm incident={incident} onCancel={() => setOpen(false)} />;
}

function ManualTriageForm({ incident, onCancel }: { incident: Incident; onCancel: () => void }) {
  const { saveTriage } = useIncidents();
  const [type, setType] = useState("");
  const [severity, setSeverity] = useState<Severity>("medie");
  const [departmentId, setDepartmentId] = useState<DepartmentId | "">("");
  const [summary, setSummary] = useState(incident.description.trim().slice(0, MAX_SUMMARY));
  const [actionsText, setActionsText] = useState("");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const actions = actionLines(actionsText);
  const tooManyActions = actions.length > MAX_ACTIONS;
  const complete =
    type.trim().length > 0 && departmentId !== "" && summary.trim().length > 0 && actions.length > 0 && !tooManyActions;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!complete || pending || !departmentId) return;
    setPending(true);
    setFailed(false);
    const triage: Triage = {
      type: type.trim(),
      severity,
      departmentId,
      summary: summary.trim(),
      actions,
      source: "manual",
    };
    const saved = await saveTriage(incident.id, triage);
    setPending(false);
    if (!saved) setFailed(true);
  }

  return (
    <form
      onSubmit={submit}
      aria-labelledby="manual-triage-title"
      className={`${surfaceClass("card", "accent")} space-y-4 p-4`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id="manual-triage-title" className="font-semibold text-fg">
            Analiză manuală
          </h3>
          <p className="mt-0.5 text-xs text-fg-subtle">Înlocuiește analiza AI. Echipa o aprobi la pasul următor.</p>
        </div>
        <Button variant="ghost" size="sm" onClick={onCancel} disabled={pending} aria-expanded className="shrink-0">
          Renunță
        </Button>
      </div>

      <Input
        label="Tipul incidentului"
        value={type}
        onChange={(event) => setType(event.target.value)}
        maxLength={MAX_TYPE}
        required
        placeholder="ex. Aglomerație"
      />

      <div className="grid grid-cols-2 gap-3">
        <SelectField
          label="Severitate"
          value={severity}
          onChange={(value) => setSeverity(value as Severity)}
          appearance="glass"
        >
          {SEVERITIES.map((item) => (
            <option key={item} value={item}>
              {SEVERITY_LABEL[item]}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Departament"
          value={departmentId}
          onChange={(value) => setDepartmentId(value as DepartmentId)}
          appearance="glass"
        >
          <option value="" disabled>
            Alege
          </option>
          {DEPARTMENTS.map((department) => (
            <option key={department.id} value={department.id}>
              {department.name}
            </option>
          ))}
        </SelectField>
      </div>

      <Textarea
        label="Rezumat"
        value={summary}
        onChange={(event) => setSummary(event.target.value)}
        maxLength={MAX_SUMMARY}
        required
        rows={3}
      />

      <Textarea
        label={`Acțiuni, câte una pe rând (maximum ${MAX_ACTIONS})`}
        value={actionsText}
        onChange={(event) => setActionsText(event.target.value)}
        required
        rows={3}
        placeholder={"ex. Trimiteți o echipă la fața locului\nSemnalizați zona"}
        aria-invalid={tooManyActions}
      />
      {tooManyActions && (
        <p role="alert" className="text-sm text-high">
          Ai {actions.length} acțiuni. Păstrează cel mult {MAX_ACTIONS}.
        </p>
      )}

      <Button type="submit" variant="primary" block disabled={!complete} loading={pending}>
        {pending ? "Se salvează…" : "Salvează analiza"}
      </Button>
      {failed && (
        <p role="alert" className="text-sm text-high">
          Analiza nu s-a salvat. Încearcă din nou.
        </p>
      )}
    </form>
  );
}
