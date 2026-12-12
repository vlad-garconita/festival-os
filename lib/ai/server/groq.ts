import { z } from "zod";
import { AIIncidentAnalysisSchema } from "../schema";
import { AIUnavailableError, TOTAL_TIMEOUT_MS, type AIProvider, type AIProviderResult } from "./provider";

const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";

// Planul gratuit are o limită mică de tokeni pe minut, separată pentru fiecare model.
// De aceea răspunsul e plafonat și, la limită, cererea trece pe modelul de rezervă.
const MAX_OUTPUT_TOKENS = 2500;

// Câmpurile astea le completează validatorul din datele noastre, deci modelul nu le mai scrie.
const GroqSchema = AIIncidentAnalysisSchema.omit({
  mode_used: true,
  ping_wave: true,
  current_radius_meters: true,
  primary_staff: true,
  ping_targets: true,
});
const FILLED_BY_VALIDATOR = {
  mode_used: "INITIAL_TRIAGE",
  ping_wave: 1,
  current_radius_meters: 0,
  primary_staff: null,
  ping_targets: [],
};

const OUTPUT_NOTE = `

OUTPUT FORMAT
Return only the fields of the JSON schema. mode_used, ping_wave, current_radius_meters, primary_staff and ping_targets are filled in by the application: do not write them. Put the leading team first in ping_staff_ids.`;

interface GroqResponse {
  model?: string;
  choices?: { finish_reason?: string; message?: { content?: string | null } }[];
  error?: { message?: string };
}

function jsonSchema() {
  const schema = z.toJSONSchema(GroqSchema) as Record<string, unknown>;
  delete schema.$schema;
  return schema;
}

export class GroqProvider implements AIProvider {
  readonly name = "groq";

  constructor(
    private models: string[],
    private effort: "low" | "medium" | "high",
  ) {}

  async analyze(system: string, userContent: string): Promise<AIProviderResult> {
    const key = process.env.GROQ_API_KEY;
    if (!key) throw new AIUnavailableError("AI neconfigurat: lipsește GROQ_API_KEY pe server.");

    const signal = AbortSignal.timeout(TOTAL_TIMEOUT_MS);
    let failure = new AIUnavailableError("Serviciul AI nu răspunde.");
    for (const model of this.models) {
      const result = await this.ask(model, key, system + OUTPUT_NOTE, userContent, signal);
      if (!(result instanceof AIUnavailableError)) return result;
      failure = result;
    }
    throw failure;
  }

  // Întoarce eroarea când merită încercat modelul de rezervă și o aruncă atunci când nu ajută.
  private async ask(model: string, key: string, system: string, userContent: string, signal: AbortSignal) {
    let status: number;
    let body: GroqResponse;
    try {
      const response = await fetch(process.env.GROQ_BASE_URL || ENDPOINT, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: system },
            { role: "user", content: userContent },
          ],
          max_completion_tokens: MAX_OUTPUT_TOKENS,
          reasoning_effort: this.effort,
          include_reasoning: false,
          response_format: {
            type: "json_schema",
            json_schema: { name: "incident_analysis", strict: true, schema: jsonSchema() },
          },
        }),
        signal,
      });
      status = response.status;
      body = (await response.json().catch(() => ({}))) as GroqResponse;
    } catch {
      throw new AIUnavailableError("Serviciul AI nu răspunde (conexiune sau timeout).");
    }

    const detail = body.error?.message;
    if (status === 401 || status === 403) throw new AIUnavailableError("Cheia API pentru AI lipsește sau e invalidă.", detail);
    if (status === 429) return new AIUnavailableError("Limita gratuită de AI a fost atinsă. Reîncearcă peste un minut.", detail);
    if (status !== 200) return new AIUnavailableError(`Eroare de la serviciul AI (${status}).`, detail);

    const choice = body.choices?.[0];
    if (choice?.finish_reason === "length") return new AIUnavailableError("Răspunsul AI a fost trunchiat.");
    try {
      const output = JSON.parse(choice?.message?.content ?? "") as Record<string, unknown>;
      return { output: { ...FILLED_BY_VALIDATOR, ...output }, model: body.model ?? model };
    } catch {
      return new AIUnavailableError("Răspunsul AI nu a putut fi citit ca JSON valid.");
    }
  }
}
