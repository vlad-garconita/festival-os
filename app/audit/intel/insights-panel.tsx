import { useState } from "react";
import { Button } from "@/components/ui/button";
import { StatusDot } from "@/components/ui/status-dot";
import { buildFacts } from "./facts";
import { insightsKey, saveInsights, useStoredInsights, type AuditInsightsResult } from "./insights-store";
import type { AuditReport } from "./model";
import { Empty, Panel } from "./ui";

type Item = AuditInsightsResult["insights"]["problems"][number];

function Evidence({ ids }: { ids: string[] }) {
  return (
    <p className="mt-1.5 flex flex-wrap gap-1">
      {ids.map((id) => (
        <span key={id} className="rounded border border-hairline px-1.5 py-px font-mono text-[10px] text-fg-subtle" title="Dovadă din datele zilei">
          {id}
        </span>
      ))}
    </p>
  );
}

function ItemList({ items }: { items: Item[] }) {
  if (items.length === 0) return <p className="text-sm text-fg-subtle">Nicio concluzie susținută de date în această secțiune.</p>;
  return (
    <ul className="space-y-3">
      {items.map((item, index) => (
        <li key={index} className="rounded-xl border border-hairline bg-white/[0.02] p-3">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-fg">
            {item.title}
            <span className={`rounded-full px-2 py-px text-[10px] font-bold uppercase tracking-wider ${item.basis === "fact" ? "bg-accent/10 text-accent" : "bg-ai/15 text-ai-text"}`}>
              {item.basis === "fact" ? "fapt" : "interpretare"}
            </span>
          </p>
          <p className="mt-1 text-sm leading-relaxed text-fg-muted">{item.detail}</p>
          <Evidence ids={item.evidence} />
        </li>
      ))}
    </ul>
  );
}

export function InsightsView({ result }: { result: AuditInsightsResult }) {
  const { insights } = result;
  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-ai/40 bg-ai/[0.07] p-4 shadow-[0_0_30px_-12px_rgb(155_107_255/0.6)]">
        <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-ai-text">D · Concluzia zilei</p>
        <p className="mt-2 leading-relaxed text-fg">{insights.summary.text || "Rezumatul AI nu a trecut verificarea pe date și a fost eliminat."}</p>
        {insights.summary.evidence.length > 0 && <Evidence ids={insights.summary.evidence} />}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <section>
          <h4 className="mb-2 text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-fg-muted">A · Probleme identificate</h4>
          <ItemList items={insights.problems} />
        </section>
        <section>
          <h4 className="mb-2 text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-fg-muted">B · Performanța echipelor</h4>
          <ItemList items={insights.team_performance} />
        </section>
      </div>
      <section>
        <h4 className="mb-2 text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-fg-muted">C · Recomandări operaționale</h4>
        {insights.recommendations.length === 0 ? (
          <p className="text-sm text-fg-subtle">Nicio recomandare susținută de date.</p>
        ) : (
          <ul className="space-y-2">
            {insights.recommendations.map((item, index) => (
              <li key={index} className="rounded-xl border border-hairline bg-white/[0.02] p-3">
                <p className="text-sm font-semibold text-fg">→ {item.action}</p>
                <p className="mt-1 text-sm text-fg-muted">{item.reason}</p>
                <Evidence ids={item.evidence} />
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-fg-subtle">Recomandările sunt sugestii pentru manageri. Nimic nu a fost executat automat, iar AI-ul nu modifică incidentele.</p>
      </section>
      {(insights.data_gaps.length > 0 || insights.rejected.length > 0) && (
        <section className="rounded-xl border border-hairline p-3 text-sm">
          {insights.data_gaps.length > 0 && (
            <>
              <h4 className="text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-fg-muted">Date lipsă</h4>
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-fg-muted">
                {insights.data_gaps.map((gap, index) => (
                  <li key={index}>{gap}</li>
                ))}
              </ul>
            </>
          )}
          {insights.rejected.length > 0 && (
            <p className="mt-2 text-xs text-fg-subtle">
              {insights.rejected.length} {insights.rejected.length === 1 ? "concluzie eliminată" : "concluzii eliminate"} la verificare (fără dovezi sau cu numere care nu apar în date).
            </p>
          )}
        </section>
      )}
    </div>
  );
}

export function InsightsSection({ report }: { report: AuditReport }) {
  const key = insightsKey(report.day, report.filters);
  const stored = useStoredInsights(key);
  const [state, setState] = useState<{ status: "idle" | "running" | "error" | "done"; message?: string }>({ status: "idle" });
  const events = report.timeline.length;
  const stale = stored && (stored.basis.incidents !== report.records.length || stored.basis.events !== events);

  async function generate() {
    setState({ status: "running" });
    try {
      const response = await fetch("/api/ai/audit", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(buildFacts(report)) });
      const body = (await response.json()) as ({ ok: true } & Omit<AuditInsightsResult, "basis">) | { ok: false; reason: string };
      if (!body.ok) {
        setState({ status: "error", message: body.reason });
        return;
      }
      saveInsights(key, { insights: body.insights, provider: body.provider, model: body.model, generatedAt: body.generatedAt, basis: { incidents: report.records.length, events } });
      setState({ status: "done" });
    } catch {
      setState({ status: "error", message: "Serviciul AI nu a răspuns. Verifică conexiunea și reîncearcă." });
    }
  }

  return (
    <Panel
      eyebrow="AI operational insights"
      title="Analistul operațional AI"
      actions={
        <Button variant="decision" size="sm" loading={state.status === "running"} disabled={report.records.length === 0} onClick={() => void generate()}>
          {stored ? "Regenerează analiza" : "Generează analiza"}
        </Button>
      }
    >
      <p className="mb-4 text-sm leading-relaxed text-fg-muted">
        AI-ul primește doar cifrele calculate din baza de date pentru selecția curentă, fără nume și fără textul rapoartelor. Fiecare concluzie trebuie să citeze dovezi,
        iar serverul elimină orice concluzie cu numere care nu apar în date.
      </p>
      {state.status === "running" && (
        <p role="status" className="mb-4 flex items-center gap-2 text-sm text-ai-text">
          <StatusDot tone="ai" live /> Se generează analiza zilei…
        </p>
      )}
      {state.status === "error" && (
        <p role="alert" className="mb-4 rounded-lg border border-critical/40 bg-critical/10 px-3 py-2 text-sm text-fg">
          {state.message}
        </p>
      )}
      {state.status === "done" && (
        <p role="status" className="mb-4 rounded-lg border border-done/40 bg-done/10 px-3 py-2 text-sm text-fg">
          Analiza a fost generată și salvată pentru această zi.
        </p>
      )}
      {report.records.length === 0 ? (
        <Empty>Nu există incidente în selecție: analiza nu poate fi completată fără date.</Empty>
      ) : stored ? (
        <>
          <p className="mb-3 text-xs text-fg-subtle">
            Generată la {new Date(stored.generatedAt).toLocaleString("ro-RO", { timeZone: "Europe/Bucharest" })} · {stored.provider} · {stored.model}
            {stale && <span className="ml-1 text-high">· au apărut date noi de atunci; regenerează pentru o analiză la zi.</span>}
          </p>
          <InsightsView result={stored} />
        </>
      ) : (
        state.status !== "running" && <Empty>Analiza nu a fost generată încă pentru această zi și aceste filtre.</Empty>
      )}
    </Panel>
  );
}
