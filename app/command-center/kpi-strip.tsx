import { formatDuration, type CommandCenterSummary } from "./metrics";

interface KpiStripProps {
  /** `null` cât timp datele se încarcă */
  summary: CommandCenterSummary | null;
  /** conectat la baza de date comună (Supabase) */
  live: boolean;
  online: boolean;
}

type Tone = "neutral" | "critical" | "decision";

interface Kpi {
  label: string;
  value: string;
  detail: string;
  tone: Tone;
}

const TONE_CLASS: Record<Tone, string> = {
  neutral: "text-ink",
  critical: "text-critical",
  decision: "text-gold",
};

function plural(count: number, one: string, many: string) {
  return count === 1 ? `1 ${one}` : `${count} ${many}`;
}

function buildKpis(summary: CommandCenterSummary): Kpi[] {
  return [
    {
      label: "Incidente deschise",
      value: String(summary.open),
      detail: summary.open === 0 ? "Niciun incident activ" : `${summary.awaitingTriage} noi, ${summary.inProgress} în lucru`,
      tone: "neutral",
    },
    {
      label: "Critice",
      value: String(summary.openCritical),
      detail: summary.openCritical === 0 ? "Nicio urgență critică" : "Deschise, severitate critică",
      tone: summary.openCritical > 0 ? "critical" : "neutral",
    },
    {
      label: "Așteaptă decizia",
      value: String(summary.awaitingDecision),
      detail:
        summary.awaitingDecision === 0
          ? "Nicio aprobare în așteptare"
          : `Cel mai vechi: ${formatDuration(summary.oldestAwaitingDecision)}`,
      tone: summary.awaitingDecision > 0 ? "decision" : "neutral",
    },
    {
      label: "Timp mediu de răspuns",
      value: formatDuration(summary.avgTimeToApproval),
      detail:
        summary.avgTimeToResolution === null
          ? "Raportare → echipă trimisă"
          : `Până la rezolvare: ${formatDuration(summary.avgTimeToResolution)}`,
      tone: "neutral",
    },
    {
      label: "Echipe disponibile",
      value: summary.teamsTotal === 0 ? "–" : `${summary.teamsFree}/${summary.teamsTotal}`,
      detail: summary.teamsTotal === 0 ? "Nicio echipă configurată" : `${plural(summary.teamsBusy, "echipă", "echipe")} în intervenție`,
      tone: "neutral",
    },
  ];
}

const PLACEHOLDER_LABELS = ["Incidente deschise", "Critice", "Așteaptă decizia", "Timp mediu de răspuns", "Echipe disponibile"];

export function KpiStrip({ summary, live, online }: KpiStripProps) {
  const connection = !live
    ? { label: "Date locale", detail: "doar în această fereastră", dot: "bg-low" }
    : online
      ? { label: "Sincronizare live", detail: "actualizare în timp real", dot: "bg-done" }
      : { label: "Fără conexiune", detail: "ultimele date primite", dot: "bg-high" };

  return (
    <section aria-label="Indicatori operaționali" className="flex flex-col border-b border-line xl:flex-row">
      <dl
        aria-busy={summary === null}
        className="grid flex-1 grid-cols-2 gap-px bg-line md:grid-cols-5"
      >
        {summary === null
          ? PLACEHOLDER_LABELS.map((label) => (
              <div key={label} className="bg-night px-5 py-3 last:col-span-2 md:last:col-span-1">
                <dt className="text-xs font-medium uppercase tracking-wider text-muted">{label}</dt>
                <dd className="mt-1 font-sign text-3xl font-bold text-line">–</dd>
                <dd className="mt-0.5 text-xs text-muted">Se încarcă</dd>
              </div>
            ))
          : buildKpis(summary).map((kpi) => (
              <div key={kpi.label} className="min-w-0 bg-night px-5 py-3 last:col-span-2 md:last:col-span-1">
                <dt className="text-xs font-medium uppercase tracking-wider text-muted">{kpi.label}</dt>
                <dd className={`mt-1 font-sign text-3xl font-bold tabular-nums ${TONE_CLASS[kpi.tone]}`}>{kpi.value}</dd>
                <dd className="mt-0.5 truncate text-xs text-muted">{kpi.detail}</dd>
              </div>
            ))}
      </dl>
      <div className="flex items-center justify-between gap-4 border-t border-line px-5 py-2.5 xl:w-56 xl:flex-col xl:items-start xl:justify-center xl:border-l xl:border-t-0">
        <p role="status" className="flex items-center gap-2 text-sm">
          <span aria-hidden className={`size-2 rounded-full ${connection.dot}`} />
          <span className="font-medium">{connection.label}</span>
          <span className="text-muted xl:hidden">· {connection.detail}</span>
        </p>
        <p className="hidden text-xs text-muted xl:block">{connection.detail}</p>
        <p className="rounded border border-line px-2 py-0.5 text-xs font-medium uppercase tracking-wider text-muted">
          Date simulate
        </p>
      </div>
    </section>
  );
}
