import { StatusDot, type StatusTone } from "@/components/ui/status-dot";
import { formatDuration, type CommandCenterSummary } from "./metrics";

interface KpiStripProps {
  /** `null` cât timp datele se încarcă */
  summary: CommandCenterSummary | null;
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
  critical: "text-critical",
  decision: "text-accent",
};

/** Punctul de lângă etichetă, doar când indicatorul cere atenție. */
const TONE_DOT: Record<Tone, StatusTone | null> = {
  neutral: null,
  critical: "critical",
  decision: "accent",
};

// Fiecare indicator e un card de sticlă: eticheta discretă sus, valoarea mare, detaliul dedesubt.
// Pe laptop (xl), cifra stă lângă text, ca înălțimea câștigată să rămână hărții.
const TILE =
  "ds-glass cc-lift cc-in relative min-w-0 px-5 py-4 " + "xl:grid xl:grid-cols-[auto_minmax(0,1fr)] xl:items-center xl:gap-x-4 xl:px-5 xl:py-3";
const VALUE = "mt-2 font-sign text-4xl font-bold leading-none xl:col-start-1 xl:row-span-2 xl:row-start-1 xl:mt-0 xl:text-[2.5rem]";
const DETAIL = "mt-2 text-xs leading-snug text-pretty text-fg-subtle xl:col-start-2 xl:row-start-2 xl:mt-0.5 xl:self-start xl:truncate";
const LABEL = "flex items-center gap-2 text-[13px] font-medium leading-snug text-fg-muted xl:col-start-2 xl:row-start-1 xl:self-end xl:truncate";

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
      detail: summary.awaitingDecision === 0 ? "Nicio aprobare în așteptare" : `Cel mai vechi: ${formatDuration(summary.oldestAwaitingDecision)}`,
      tone: summary.awaitingDecision > 0 ? "decision" : "neutral",
    },
    {
      label: "Echipe disponibile",
      value: summary.teamsTotal === 0 ? "–" : `${summary.teamsFree}/${summary.teamsTotal}`,
      detail: summary.teamsTotal === 0 ? "Nicio echipă configurată" : `${plural(summary.teamsBusy, "echipă ocupată", "echipe ocupate")}`,
      tone: "neutral",
    },
  ];
}

const PLACEHOLDER_LABELS = ["Incidente deschise", "Critice", "Așteaptă decizia", "Echipe disponibile"];

export function KpiStrip({ summary }: KpiStripProps) {
  return (
    <section aria-label="Indicatori operaționali" className="shrink-0">
      <dl aria-busy={summary === null} className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {summary === null
          ? PLACEHOLDER_LABELS.map((label, index) => (
              <div key={label} className={TILE} style={{ ["--cc-i" as string]: index + 1 }}>
                <dt className={LABEL}>{label}</dt>
                <dd className={`${VALUE} text-fg-subtle`}>–</dd>
                <dd className={DETAIL}>Se încarcă</dd>
              </div>
            ))
          : buildKpis(summary).map((kpi, index) => {
              const dot = TONE_DOT[kpi.tone];
              return (
                <div
                  key={kpi.label}
                  className={`${TILE} ${kpi.tone === "critical" ? "ds-glow-critical" : kpi.tone === "decision" ? "ds-glow-accent" : ""}`}
                  style={{ ["--cc-i" as string]: index + 1 }}
                >
                  <dt className={LABEL}>
                    {dot && <StatusDot tone={dot} />}
                    {kpi.label}
                  </dt>
                  <dd className={`${VALUE} tabular-nums ${TONE_CLASS[kpi.tone]}`}>
                    {/* cheia repornește animația scurtă când se schimbă valoarea */}
                    <span key={kpi.value} className="cc-tick">
                      {kpi.value}
                    </span>
                  </dd>
                  <dd title={kpi.detail} className={DETAIL}>
                    {kpi.detail}
                  </dd>
                </div>
              );
            })}
      </dl>
    </section>
  );
}
