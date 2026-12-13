import assert from "node:assert/strict";
import { it } from "node:test";
import { BRACELETS, braceletScanEvent, scanReasonFor } from "@/lib/bracelets";

it("doar Medical și Securitate pot scana", () => {
  assert.equal(scanReasonFor("medical"), "medical");
  assert.equal(scanReasonFor("securitate"), "securitate");
  assert.equal(scanReasonFor("tehnic"), null);
  assert.equal(scanReasonFor(undefined), null);
});

it("în jurnal nu ajung numele sau datele medicale", () => {
  for (const bracelet of BRACELETS) {
    const event = braceletScanEvent("a".repeat(36), bracelet.code, "securitate", "med-1", "Dan");
    const text = JSON.stringify(event);
    assert.ok(event.id.length <= 64, event.id);
    for (const secret of [bracelet.name, bracelet.ticket, ...Object.values(bracelet.medical)]) assert.ok(!text.includes(secret), secret);
  }
});
