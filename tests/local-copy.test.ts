import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { dataAge, eventsToKeep, incidentsToKeep } from "@/lib/local-copy";
import { DEMO_INCIDENTS } from "@/lib/mock-data";
import type { Incident, IncidentStatus } from "@/lib/types";

const make = (status: IncidentStatus, count: number): Incident[] =>
  Array.from({ length: count }, (_, index) => ({ ...DEMO_INCIDENTS[0], id: `${status}-${index}`, status }));

describe("copia de pe telefon", () => {
  it("păstrează toate incidentele deschise și doar ultimele rezolvate", () => {
    const kept = incidentsToKeep([...make("rezolvat", 150), ...make("aprobat", 400)]);
    assert.equal(kept.filter((item) => item.status === "aprobat").length, 400);
    assert.deepEqual(kept.filter((item) => item.status === "rezolvat").map((item) => item.id).slice(-1), ["rezolvat-99"]);
  });

  it("din jurnal păstrează partea cea mai nouă", () => {
    const kept = eventsToKeep(Array.from({ length: 3500 }, (_, index) => index));
    assert.equal(kept.length, 3000);
    assert.equal(kept.at(-1), 3499);
  });

  it("spune cât de vechi sunt datele, după ora României", () => {
    const now = Date.parse("2026-12-16T13:00:00Z");
    assert.equal(dataAge("2026-12-16T12:32:00Z", now), "Date de la 14:32");
    assert.match(dataAge("2026-12-15T12:32:00Z", now), /^Date de la 15 dec\.?, 14:32$/);
    assert.equal(dataAge(null, now), "Nu avem date salvate");
  });
});
