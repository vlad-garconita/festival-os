// Citește textele din content/legal/. Acoperă doar ce folosesc ele: titluri, paragrafe, liste, un citat și tabele.
// Fișierele rămân neatinse; semnele scăpate cu „\” la export („1\.”, „\*\*”) se curăță doar la afișare.

export type LegalBlock =
  | { type: "title" | "heading" | "paragraph" | "note"; text: string }
  | { type: "list"; items: string[] }
  | { type: "table"; head: string[]; rows: string[][] };

export interface LegalSpan {
  text: string;
  style?: "strong" | "em";
  href?: string;
}

const cells = (line: string) =>
  line
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim());

export function parseLegal(source: string): LegalBlock[] {
  const text = source.replace(/\r\n/g, "\n").replace(/\\+(?=[*.])/g, "");
  return text
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block): LegalBlock => {
      const lines = block.split("\n");
      if (block.startsWith("# ")) return { type: "title", text: block.slice(2) };
      if (block.startsWith("## ")) return { type: "heading", text: block.slice(3) };
      if (block.startsWith("> ")) return { type: "note", text: lines.map((line) => line.replace(/^>\s?/, "")).join(" ") };
      if (lines.every((line) => line.startsWith("* "))) return { type: "list", items: lines.map((line) => line.slice(2)) };
      if (lines.length > 1 && lines.every((line) => line.startsWith("|"))) {
        const [head, , ...rows] = lines.map(cells);
        return { type: "table", head, rows };
      }
      return { type: "paragraph", text: lines.join(" ") };
    });
}

const LINK = /([\w.+-]+@[\w-]+(?:\.[\w-]+)+|www\.[\w-]+(?:\.[\w-]+)+)/;

/** Bucățile unui rând: text simplu, **îngroșat**, *cursiv*; adresele de email și de site devin linkuri. */
export function legalSpans(text: string): LegalSpan[] {
  return text
    .split(/(\*\*[^*]+\*\*|\*[^*]+\*)/)
    .filter(Boolean)
    .flatMap((part): LegalSpan[] => {
      const style = /^\*\*.+\*\*$/.test(part) ? "strong" : /^\*.+\*$/.test(part) ? "em" : undefined;
      const plain = style ? part.replace(/^\*+|\*+$/g, "") : part;
      return plain
        .split(LINK)
        .filter(Boolean)
        .map((piece) => ({
          text: piece,
          ...(style && { style }),
          ...(LINK.test(piece) && { href: piece.includes("@") ? `mailto:${piece}` : `https://${piece}` }),
        }));
    });
}
