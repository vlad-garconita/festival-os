"use client";

import Link from "next/link";
import { useState } from "react";
import { BrandLogo } from "@/components/brand";
import { GlassPanel } from "@/components/ui/surface";
import { legalSpans, type LegalBlock } from "@/lib/legal";

type Language = "en" | "ro";

const LANGUAGES: { id: Language; short: string; name: string }[] = [
  { id: "en", short: "EN", name: "English" },
  { id: "ro", short: "RO", name: "Română" },
];
const BACK: Record<Language, string> = { en: "Back to the app", ro: "Înapoi la aplicație" };

export function PolicyView({ ro, en }: Record<Language, LegalBlock[]>) {
  const [language, setLanguage] = useState<Language>("ro");
  const texts = { ro, en };

  return (
    <main className="ds-scope relative isolate flex-1 px-4 pt-[calc(env(safe-area-inset-top)+1.25rem)] pb-12 sm:px-6">
      <div className="ds-backdrop" aria-hidden />
      <div className="mx-auto w-full max-w-3xl">
        <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <BrandLogo className="h-7 w-auto" priority />
          <div role="group" aria-label="Limba / Language" className="flex gap-1 rounded-full border border-hairline-strong bg-white/[0.03] p-1">
            {LANGUAGES.map(({ id, short, name }) => (
              <button
                key={id}
                type="button"
                lang={id}
                aria-label={`${short}, ${name}`}
                aria-pressed={language === id}
                onClick={() => setLanguage(id)}
                className={`min-h-11 min-w-14 rounded-full px-4 text-sm font-semibold transition-colors duration-200 ${
                  language === id ? "bg-accent text-accent-ink" : "text-fg-muted hover:text-fg"
                }`}
              >
                {short}
              </button>
            ))}
          </div>
        </header>

        {LANGUAGES.map(({ id }) => (
          <article key={id} lang={id} hidden={language !== id} className="mt-8 space-y-4 leading-relaxed">
            {texts[id].map((block, index) => (
              <Block key={index} block={block} />
            ))}
          </article>
        ))}

        <Link href="/field" className="mt-10 inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4">
          {BACK[language]}
        </Link>
      </div>
    </main>
  );
}

function Block({ block }: { block: LegalBlock }) {
  switch (block.type) {
    case "title":
      return <h1 className="font-sign text-4xl font-extrabold leading-tight sm:text-5xl"><Spans text={block.text} /></h1>;
    case "heading":
      return <h2 className="pt-6 font-sign text-2xl font-bold"><Spans text={block.text} /></h2>;
    case "note":
      return <GlassPanel className="p-5"><Spans text={block.text} /></GlassPanel>;
    case "list":
      return (
        <ul className="list-disc space-y-2 pl-5 marker:text-accent">
          {block.items.map((item) => (
            <li key={item}><Spans text={item} /></li>
          ))}
        </ul>
      );
    case "table":
      return (
        <GlassPanel depth="card" className="overflow-hidden">
          <table className="w-full text-left text-sm">
            {/* Pe telefon, fiecare rând devine un bloc, ca textul să nu se înghesuie pe trei coloane. */}
            <thead className="hidden sm:table-header-group">
              <tr>
                {block.head.map((cell) => (
                  <th key={cell} scope="col" className="border-b border-hairline-strong px-4 py-3 text-fg-muted"><Spans text={cell} /></th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {block.rows.map((row) => (
                <tr key={row[0]} className="block px-4 py-3 sm:table-row sm:p-0">
                  {row.map((cell, index) => (
                    <td key={index} className="block py-1 align-top sm:table-cell sm:px-4 sm:py-3">
                      {index > 0 && <span className="block text-xs text-fg-muted sm:hidden">{block.head[index]}</span>}
                      <Spans text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </GlassPanel>
      );
    default:
      return <p><Spans text={block.text} /></p>;
  }
}

function Spans({ text }: { text: string }) {
  return legalSpans(text).map((span, index) => {
    const content = span.href ? (
      <a href={span.href} className="text-accent underline underline-offset-4">{span.text}</a>
    ) : (
      span.text
    );
    if (span.style === "strong") return <strong key={index}>{content}</strong>;
    if (span.style === "em") return <em key={index}>{content}</em>;
    return <span key={index}>{content}</span>;
  });
}
