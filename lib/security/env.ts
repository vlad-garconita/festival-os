// Verificarea variabilelor de mediu. Mesajele conțin doar NUMELE variabilelor, niciodată valorile.

type Env = Record<string, string | undefined>;

const PROVIDERS = ["groq", "anthropic", "none"] as const;

/** De ce nu poate rula AI-ul pe server, sau null dacă e configurat (ori oprit intenționat cu AI_PROVIDER=none). */
export function aiEnvProblem(env: Env = process.env): string | null {
  const provider = (env.AI_PROVIDER || "groq").toLowerCase();
  if (!PROVIDERS.includes(provider as (typeof PROVIDERS)[number])) return `AI_PROVIDER necunoscut (${PROVIDERS.join(" | ")}).`;
  if (provider === "groq" && !env.GROQ_API_KEY) return "lipsește GROQ_API_KEY";
  if (provider === "anthropic" && !env.ANTHROPIC_API_KEY) return "lipsește ANTHROPIC_API_KEY";
  return null;
}

// Valori care arată ca secrete de server, după format.
const SECRET_VALUE = /^(sb_secret_|gsk_|sk-ant-|sk-|xox[bp]-|ghp_|github_pat_)/;
const SECRET_NAME = /SECRET|SERVICE_ROLE|PRIVATE|PASSWORD|TOKEN|CREDENTIAL|(?<!PUBLISHABLE_)API_KEY/;

function isServiceRoleJwt(value: string) {
  const payload = value.split(".")[1];
  if (!payload) return false;
  try {
    return /"role"\s*:\s*"service_role"/.test(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return false;
  }
}

/** Variabile NEXT_PUBLIC_ (ajung în browser) care par secrete. Întoarce doar numele. */
export function publicSecretLeaks(env: Env = process.env): string[] {
  return Object.entries(env)
    .filter(([name]) => name.startsWith("NEXT_PUBLIC_"))
    .filter(([name, value]) => SECRET_NAME.test(name) || (!!value && (SECRET_VALUE.test(value) || isServiceRoleJwt(value))))
    .map(([name]) => name);
}

/** Probleme de configurare la pornire. Nu oprește aplicația: modul demo merge fără Supabase și fără AI. */
export function envWarnings(env: Env = process.env): string[] {
  const warnings: string[] = [];
  const leaks = publicSecretLeaks(env);
  if (leaks.length > 0) warnings.push(`Variabile publice care par secrete (ajung în browser!): ${leaks.join(", ")}`);
  if (!!env.NEXT_PUBLIC_SUPABASE_URL !== !!env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    warnings.push("Supabase e configurat pe jumătate: trebuie atât NEXT_PUBLIC_SUPABASE_URL, cât și NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
  }
  const ai = aiEnvProblem(env);
  if (ai) warnings.push(`AI oprit: ${ai}.`);
  if (!!env.UPSTASH_REDIS_REST_URL !== !!env.UPSTASH_REDIS_REST_TOKEN) {
    warnings.push("Upstash e configurat pe jumătate: limitele de cereri se țin doar în memoria fiecărei instanțe.");
  }
  if (env.NODE_ENV === "production" && env.TRUSTED_PROXY !== "netlify" && env.TRUSTED_PROXY !== "vercel" && env.VERCEL !== "1") {
    warnings.push("TRUSTED_PROXY lipsește (pe Netlify: TRUSTED_PROXY=netlify): limitele de cereri se țin într-o singură găleată pentru toți.");
  }
  return warnings;
}
