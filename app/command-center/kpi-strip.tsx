import { Badge } from "@/components/ui/badge";
import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import { surfaceClass } from "@/components/ui/surface";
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
  neutral: "text-fg",
  critical: "text-critical [text-shadow:0_0_22px_rgb(255_79_110/0.35)]",
  decision: "text-accent [text-shadow:0_0_22px_rgb(57_230_255/0.35)]",
};

/** Linia luminoasă de sus a unui indicator care cere atenție. */
const TONE_EDGE: Record<Tone, string | null> = {
  neutral: null,
  critical: "via-critical",
  decision: "via-accent",
};

const TILE =
  "relative min-w-0 px-5 py-3.5 md:before:absolute md:before:inset-y-4 md:before:left-0 md:before:w-px md:before:bg-hairline md:first:before:hidden " +
  "last:col-span-2 md:last:col-span-1";
const LABEL = "text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-fg-muted";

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
          ? "Raportare → echipă trimisă, ultimele 24 h"
          : `Rezolvare: ${formatDuration(summary.avgTimeToResolution)} (ultimele 24 h)`,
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
  const connection: { label: string; detail: string; tone: StatusTone; live: boolean } = !live
    ? { label: "Date locale", detail: "doar în această fereastră", tone: "low", live: false }
    : online
      ? { label: "Sincronizare live", detail: "actualizare în timp real", tone: "accent", live: true }
      : { label: "Fără conexiune", detail: "ultimele date primite", tone: "high", live: false };

  return (
    <section aria-label="Indicatori operaționali" className={`${surfaceClass("panel")} flex flex-col overflow-hidden xl:flex-row`}>
      <dl aria-busy={summary === null} className="grid flex-1 grid-cols-2 gap-y-1 py-1 md:grid-cols-5 md:gap-y-0">
        {summary === null
          ? PLACEHOLDER_LABELS.map((label) => (
              <div key={label} className={TILE}>
                <dt className={LABEL}>{label}</dt>
                <dd className="mt-1 font-sign text-4xl font-bold leading-none text-fg-subtle">–</dd>
                <dd className="mt-1.5 text-xs text-fg-subtle">Se încarcă</dd>
              </div>
            ))
          : buildKpis(summary).map((kpi) => {
              const edge = TONE_EDGE[kpi.tone];
              return (
                <div key={kpi.label} className={TILE}>
                  {edge && (
                    <span
                      aria-hidden
                      className={`absolute inset-x-5 top-0 h-px bg-linear-to-r from-transparent to-transparent ${edge}`}
                    />
                  )}
                  <dt className={LABEL}>{kpi.label}</dt>
                  <dd className={`mt-1 font-sign text-4xl font-bold leading-none tabular-nums ${TONE_CLASS[kpi.tone]}`}>
                    {kpi.value}
                  </dd>
                  <dd className="mt-1.5 truncate text-xs text-fg-subtle">{kpi.detail}</dd>
                </div>
              );
            })}
      </dl>
      <div className="flex items-center justify-between gap-4 border-t border-hairline px-5 py-2.5 xl:w-60 xl:flex-col xl:items-start xl:justify-center xl:gap-2 xl:border-l xl:border-t-0">
        <p role="status" className="flex items-center gap-2 text-sm">
          <StatusDot tone={connection.tone} live={connection.live} />
          <span className="font-semibold">{connection.label}</span>
          <span className="text-fg-muted xl:hidden">· {connection.detail}</span>
        </p>
        <p className="hidden text-xs text-fg-subtle xl:block">{connection.detail}</p>
        <Badge>Date simulate</Badge>
      </div>
    </section>
  );
}
