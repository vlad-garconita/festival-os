import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, it } from "node:test";
import { callHref, incidentHref, siteHref } from "../lib/mobile";
import { noticeId, pulses } from "../lib/native-rules";

describe("Aplicația de iPhone", () => {
  it("fiecare ecran din Teren are și pagina pentru aplicație", () => {
    const pages = readdirSync("app/field", { recursive: true, encoding: "utf8" }).filter((file) => /(^|\/)page\.tsx$/.test(file));
    assert.ok(pages.length > 10);
    for (const page of pages) {
      const folder = dirname(page).replace(/\/\[id\]$/, "");
      assert.ok(existsSync(join("app/field", folder, "page.mobile.tsx")), `lipsește app/field/${folder}/page.mobile.tsx`);
    }
  });

  it("adresele: pe site cu id în cale, în aplicație cu id ca parametru", () => {
    assert.equal(incidentHref("INC-1", false), "/field/incident/INC-1");
    assert.equal(incidentHref("a b&c", true), "/field/incident?id=a%20b%26c");
    assert.equal(callHref("INC-1", false), "/field/call/INC-1");
    assert.equal(callHref("INC-1", true), "/field/call?id=INC-1");
    assert.equal(siteHref("/command-center", false), "/command-center");
    assert.match(siteHref("/command-center", true), /^https:\/\/.+\/command-center$/);
  });

  it("vibrații: atingere, confirmare, alarmă cu pauze, oprire", () => {
    assert.deepEqual(pulses(8), { kind: "tap" });
    assert.deepEqual(pulses([12, 40, 12]), { kind: "confirm" });
    assert.deepEqual(pulses([600, 120, 1000]), { kind: "alarm", beats: [{ at: 0, duration: 600 }, { at: 720, duration: 1000 }] });
    assert.deepEqual(pulses(0), { kind: "stop" });
  });

  it("numărul notificării e stabil și încape în 32 de biți", () => {
    assert.equal(noticeId("INC-1"), noticeId("INC-1"));
    assert.notEqual(noticeId("INC-1"), noticeId("INC-2"));
    for (const tag of ["", "x".repeat(500), "ăîșț"]) assert.ok(Number.isInteger(noticeId(tag)) && noticeId(tag) >= 0 && noticeId(tag) < 2 ** 31);
  });
});
