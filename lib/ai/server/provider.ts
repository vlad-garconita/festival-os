import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { AIIncidentAnalysisSchema } from "../schema";
import { GroqProvider } from "./groq";

// AIProvider: abstracția de furnizor. Restul aplicației nu știe ce model rulează.
// Pentru alt furnizor: o clasă nouă care implementează AIProvider + o ramură în getProvider().
// Cheile API stau DOAR pe server (variabile de mediu fără prefixul NEXT_PUBLIC_).

// Sub maxDuration (60 s) din route.ts, cu tot cu reîncercare: altfel Vercel oprește funcția fără răspuns JSON.
export const TOTAL_TIMEOUT_MS = 50_000;

export interface AIProviderResult {
  output: unknown; // JSON-ul brut; validarea o face IncidentAIValidator
  model: string;
}

export interface AIProvider {
  readonly name: string;
  analyze(system: string, userContent: string): Promise<AIProviderResult>;
}

export class AIUnavailableError extends Error {
  constructor(
    message: string,
    readonly detail?: string,
  ) {
    super(message);
  }
}

class AnthropicProvider implements AIProvider {
  readonly name = "anthropic";
  private client = new Anthropic({ timeout: TOTAL_TIMEOUT_MS, maxRetries: 1 });

  constructor(
    private model: string,
    private effort: "low" | "medium" | "high",
  ) {}

  async analyze(system: string, userContent: string): Promise<AIProviderResult> {
    try {
      const response = await this.client.beta.messages.parse({
        model: this.model,
        max_tokens: 16000,
        system,
        messages: [{ role: "user", content: userContent }],
        output_config: { effort: this.effort, format: betaZodOutputFormat(AIIncidentAnalysisSchema) },
        // Dacă modelul principal refuză, API-ul reîncearcă pe un model de rezervă în același apel.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      }, { signal: AbortSignal.timeout(TOTAL_TIMEOUT_MS) });
      if (response.stop_reason === "refusal") throw new AIUnavailableError("Modelul a refuzat cererea.");
      if (response.stop_reason === "max_tokens") throw new AIUnavailableError("Răspunsul AI a fost trunchiat.");
      if (!response.parsed_output) throw new AIUnavailableError("Răspunsul AI nu a putut fi citit ca JSON valid.");
      return { output: response.parsed_output, model: response.model };
    } catch (error) {
      if (error instanceof AIUnavailableError) throw error;
      if (error instanceof Anthropic.AuthenticationError) throw new AIUnavailableError("Cheia API pentru AI lipsește sau e invalidă.");
      if (error instanceof Anthropic.RateLimitError) throw new AIUnavailableError("Prea multe cereri către AI. Reîncearcă peste câteva secunde.");
      if (error instanceof Anthropic.APIConnectionError || error instanceof Anthropic.APIUserAbortError) throw new AIUnavailableError("Serviciul AI nu răspunde (conexiune sau timeout).");
      if (error instanceof Anthropic.APIError) throw new AIUnavailableError(`Eroare de la serviciul AI (${error.status ?? "?"}).`, error.message);
      const message = error instanceof Error ? error.message : "";
      if (/credential|api key|apiKey|authentication/i.test(message)) {
        throw new AIUnavailableError("AI neconfigurat: lipsește ANTHROPIC_API_KEY pe server.", message);
      }
      throw new AIUnavailableError("Eroare neașteptată la analiza AI.", message || undefined);
    }
  }
}

export function getProvider(): AIProvider | null {
  const provider = (process.env.AI_PROVIDER || "groq").toLowerCase();
  const effort = process.env.AI_EFFORT;
  if (provider === "none") return null;
  if (provider === "groq") {
    const models = [process.env.AI_MODEL || "openai/gpt-oss-120b", "openai/gpt-oss-20b"];
    return new GroqProvider([...new Set(models)], effort === "low" || effort === "high" ? effort : "medium");
  }
  if (provider === "anthropic") {
    // Fără ANTHROPIC_API_KEY, SDK-ul folosește și un profil `ant auth login`, dacă există pe server.
    return new AnthropicProvider(
      process.env.AI_MODEL || "claude-opus-5-5",
      effort === "low" || effort === "high" ? effort : "medium",
    );
  }
  return null;
}
