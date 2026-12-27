import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { openIncidents } from "../lib/field/open-incidents";
import type { Incident, IncidentStatus, Severity } from "../lib/types";

const make = (id: string, status: IncidentStatus, severity: Severity | null, at: string) =>
  ({ id, status, triage: severity && { severity }, history: [{ status: "raportat", at }] }) as unknown as Incident;

const list = [
  make("vechi-critic", "aprobat", "critica", "2026-12-27T10:00:00Z"),
  make("rezolvat", "rezolvat", "critica", "2026-12-27T12:00:00Z"),
  make("fara-analiza", "raportat", null, "2026-12-27T13:00:00Z"),
  make("mediu", "analizat", "medie", "2026-12-27T11:00:00Z"),
  make("nou-critic", "in_lucru", "critica", "2026-12-27T11:30:00Z"),
];

describe("Incidentele deschise din Teren", () => {
  it("fără cele rezolvate, întâi cele grave, apoi cele noi", () => {
    assert.deepEqual(openIncidents(list).map((item) => item.id), ["nou-critic", "vechi-critic", "mediu", "fara-analiza"]);
  });
  it("critice: doar cele critice încă deschise", () => {
    assert.deepEqual(openIncidents(list, true).map((item) => item.id), ["nou-critic", "vechi-critic"]);
  });
});
