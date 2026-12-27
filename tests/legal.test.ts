import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { legalSpans, parseLegal, type LegalBlock } from "@/lib/legal";
import { isPublicPage } from "@/lib/public-pages";

const source = (language: string) => readFileSync(`content/legal/privacy-policy.${language}.md`, "utf8");
const texts = (block: LegalBlock) =>
  block.type === "list" ? block.items : block.type === "table" ? [...block.head, ...block.rows.flat()] : [block.text];
const shown = (language: string) => parseLegal(source(language)).flatMap(texts).flatMap(legalSpans).map((span) => span.text).join(" ");
const words = (text: string) => text.match(/[\p{L}\p{N}]+/gu) ?? [];

describe("politica de confidențialitate", () => {
  for (const language of ["ro", "en"]) {
    it(`${language}: apar toate cuvintele din fișier, în ordine, fără semne de formatare`, () => {
      assert.deepEqual(words(shown(language)), words(source(language)));
      assert.doesNotMatch(shown(language), /[\\*|>#]/);
    });
  }

  it("cele două limbi au aceeași structură", () => {
    const shape = (language: string) =>
      parseLegal(source(language)).map((block) => `${block.type}:${block.type === "list" ? block.items.length : block.type === "table" ? block.rows.length : 1}`);
    assert.deepEqual(shape("ro"), shape("en"));
    assert.equal(shape("ro").filter((item) => item.startsWith("heading")).length, 11);
    assert.equal(shape("ro").filter((item) => item.startsWith("table")).length, 2);
  });

  it("listele cu „-” și cu „*” devin liste, nu paragrafe", () => {
    for (const mark of ["-", "*"]) {
      assert.deepEqual(parseLegal(`${mark} unu;\n${mark} doi.`), [{ type: "list", items: ["unu;", "doi."] }]);
    }
    for (const language of ["ro", "en"]) {
      const blocks = parseLegal(source(language));
      assert.equal(blocks.filter((block) => block.type === "list").length, 2);
      assert.ok(blocks.every((block) => block.type !== "paragraph" || !/^[-*|>#]\s/.test(block.text)));
    }
  });

  it("textul îngroșat și linkurile sunt recunoscute, inclusiv cele scăpate cu „\\”", () => {
    const [note] = parseLegal("> \\\\\\*\\\\\\*Demo.\\\\\\*\\\\\\* Scrie la **a@b.com** sau www.exemplu.ro.");
    assert.equal(note.type, "note");
    assert.deepEqual(legalSpans(texts(note)[0]), [
      { text: "Demo.", style: "strong" },
      { text: " Scrie la " },
      { text: "a@b.com", style: "strong", href: "mailto:a@b.com" },
      { text: " sau " },
      { text: "www.exemplu.ro", href: "https://www.exemplu.ro" },
      { text: "." },
    ]);
  });

  it("doar /privacy e public; aplicația își păstrează datele live", () => {
    assert.ok(isPublicPage("/privacy"));
    for (const path of ["/", "/field", "/command-center", "/audit", "/incidents", "/privacy-intern"]) assert.ok(!isPublicPage(path), path);
  });
});
