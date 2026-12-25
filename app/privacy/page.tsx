import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Metadata } from "next";
import { parseLegal } from "@/lib/legal";
import { PolicyView } from "./policy-view";

export const metadata: Metadata = {
  title: "Politica de confidențialitate · FESTIVAL OS",
  description: "Ce date folosește FESTIVAL OS și ce drepturi ai. Privacy policy, in English and Romanian.",
};

// Pagina e statică: textul se citește la build, nu la fiecare vizită.
async function policy(language: "ro" | "en") {
  return parseLegal(await readFile(path.join(process.cwd(), "content", "legal", `privacy-policy.${language}.md`), "utf8"));
}

export default async function PrivacyPage() {
  const [ro, en] = await Promise.all([policy("ro"), policy("en")]);
  return <PolicyView ro={ro} en={en} />;
}
