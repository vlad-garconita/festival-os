import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { reporterCategory } from "@/app/audit/history-model";
import { REPORT_CATEGORIES } from "@/lib/field/report-form";
import { DEPARTMENTS } from "@/lib/mock-data";
import { composeDescription, incidentRef, type IncidentReport } from "@/lib/field/sync";

const base: IncidentReport = { title: "Coadă blocată", category: null, description: "", severity: null, departmentId: null, zoneId: "main-stage", position: null };

describe("formularul de raportare", () => {
  it("categoriile sunt exact departamentele din ierarhie, iar Audit le recunoaște", () => {
    assert.deepEqual(REPORT_CATEGORIES.map((item) => item.departmentId).sort(), DEPARTMENTS.map((item) => item.id).sort());
    for (const { label } of REPORT_CATEGORIES) {
      const ref = reporterCategory(composeDescription({ ...base, category: label, description: "Detalii" }));
      assert.equal(ref.reporterLabel, label, label);
    }
  });

  it("fără descriere păstrează formatul citit de Audit și trece regula bazei de date (min. 3 caractere)", () => {
    const text = composeDescription({ ...base, category: "Medical" });
    assert.equal(text, "Coadă blocată [Medical]: Fără detalii suplimentare.");
    assert.equal(reporterCategory(text).id, "medical");
    assert.ok(text.trim().length >= 3);
  });

  it("indiciile de severitate și departament rămân la final, sub limita de 1000 de caractere", () => {
    const text = composeDescription({ ...base, description: "x".repeat(2000), severity: "critica", departmentId: "medical" });
    assert.ok(text.length <= 1000);
    assert.match(text, /Severitate estimată de raportor: critică\. Departament sugerat: Medical\.$/);
  });

  it("referința vine din id-ul incidentului", () => {
    assert.equal(incidentRef("3f9a2c7d0e1b4a5c8d9e0f1a2b3c4d5e"), "FOS-3F9A2C");
    assert.notEqual(incidentRef("aaaaaa00"), incidentRef("bbbbbb00"));
  });
});
