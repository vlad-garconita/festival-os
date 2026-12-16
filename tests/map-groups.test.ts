import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BUBBLE_GAP, canSeparate, groupIncidents, incidentCount, matchesFilter, NO_FILTER, type MapView } from "@/components/map-3d/groups";
import { placeIncidents } from "@/components/map-3d/layout";
import { ZONES } from "@/lib/mock-data";
import { isUncovered } from "@/lib/dispatch/crews";
import { loadAllPages, PAGE } from "@/lib/pages";
import type { DepartmentId, Incident, Severity } from "@/lib/types";

const SEVERITIES: (Severity | null)[] = ["critica", "ridicata", "medie", "scazuta", null];
const DEPARTMENTS: DepartmentId[] = ["medical", "securitate", "tehnic"];

// 600 de puncte răspândite regulat prin zone; unul din patru nu are pin.
const incidents = Array.from({ length: 600 }, (_, index): Incident => {
  const zone = ZONES[index % ZONES.length];
  const severity = SEVERITIES[index % SEVERITIES.length];
  const at = (step: number) => ((index * step) % 1) - 0.5;
  return {
    id: `T${String(index).padStart(3, "0")}`,
    description: "Test",
    zoneId: zone.id,
    position: index % 4 === 0 ? null : { x: zone.x + at(0.618) * zone.width, y: zone.y + at(0.414) * zone.depth },
    photoUrl: null,
    reportedBy: "Test",
    status: severity ? "analizat" : "raportat",
    triage: severity && { type: "Test", severity, departmentId: DEPARTMENTS[index % 3], summary: "", actions: [], source: "manual" },
    teamId: null,
    history: [],
  };
});
const { placed } = placeIncidents(incidents);
const overview: MapView = { zoom: 8, polar: 0.96, azimuth: 0.42 };
const close: MapView = { ...overview, zoom: 400 };
const flat: MapView = { zoom: 8, polar: 0, azimuth: 0 };

describe("gruparea incidentelor pe hartă", () => {
  it("niciun incident nu se pierde și niciunul nu apare de două ori", () => {
    for (const view of [overview, close, flat]) {
      const ids = groupIncidents(placed, view).flatMap((group) => group.items.map((item) => item.incident.id));
      assert.equal(ids.length, placed.length);
      assert.equal(new Set(ids).size, placed.length);
    }
  });

  it("bulele nu se suprapun, deci numărul lor nu crește cu incidentele", () => {
    const groups = groupIncidents(placed, flat);
    for (const a of groups) {
      for (const b of groups) {
        if (a !== b) assert.ok(Math.hypot(a.point[0] - b.point[0], a.point[1] - b.point[1]) * flat.zoom >= BUBBLE_GAP);
      }
    }
    assert.ok(groups.length < 80, `${groups.length} bule`);
  });

  it("la mărire, pinurile se despart, dar cele fără loc exact rămân împreună", () => {
    const groups = groupIncidents(placed, close);
    assert.ok(groups.length > groupIncidents(placed, overview).length * 3);
    const zones = new Set(placed.filter((item) => !item.exact).map((item) => item.zone.id));
    assert.equal(groups.filter((group) => group.items.some((item) => !item.exact)).length, zones.size);
  });

  it("ordinea primită nu schimbă bulele", () => {
    const keys = (items: typeof placed) => groupIncidents(items, overview).map((group) => `${group.key}:${group.items.length}`);
    assert.deepEqual(keys([...placed].reverse()), keys(placed));
  });

  it("un critic se vede în bula lui, iar neanalizatele nu trec drept scăzute", () => {
    const critical = placed.find((item) => item.incident.triage?.severity === "critica")!;
    const group = groupIncidents(placed, overview).find(({ items }) => items.includes(critical))!;
    assert.equal(group.worst, "critica");
    const unknown = placed.filter((item) => item.incident.triage === null);
    const [only] = groupIncidents([unknown[0]], overview);
    assert.equal(only.worst, "neanalizat");
    assert.equal(only.counts.scazuta, 0);
  });

  it("aceeași zonă fără pin: mărirea nu ajută, doar lista", () => {
    const sameZone = placed.filter((item) => !item.exact && item.zone.id === "main-stage");
    assert.ok(sameZone.length > 1);
    assert.equal(canSeparate(groupIncidents(sameZone, close)[0]), false);
  });

  it("filtrul lasă doar nivelul și departamentul cerut", () => {
    const shown = incidents.filter((incident) => matchesFilter(incident, { ...NO_FILTER, levels: ["critica"], departmentId: "medical" }));
    assert.ok(shown.length > 0);
    assert.ok(shown.every(({ triage }) => triage?.severity === "critica" && triage.departmentId === "medical"));
    assert.equal(incidents.filter((incident) => matchesFilter(incident, NO_FILTER)).length, incidents.length);
  });

  it("un neanalizat nu dispare când alegi un departament: poate fi al oricăruia", () => {
    const shown = incidents.filter((incident) => matchesFilter(incident, { ...NO_FILTER, departmentId: "medical" }));
    assert.equal(shown.filter((incident) => incident.triage === null).length, incidents.filter((incident) => incident.triage === null).length);
    assert.ok(shown.every(({ triage }) => triage === null || triage.departmentId === "medical"));
  });

  it("„De decis” lasă doar ce așteaptă aprobarea", () => {
    const shown = incidents.filter((incident) => matchesFilter(incident, { ...NO_FILTER, decision: true }));
    assert.ok(shown.length > 0 && shown.every((incident) => incident.status === "analizat"));
  });

  it("roșu plin doar cât un critic nu are echipă trimisă", () => {
    const critical = incidents.find((incident) => incident.triage?.severity === "critica")!;
    assert.equal(isUncovered(critical), true);
    assert.equal(isUncovered({ ...critical, status: "aprobat", teamId: "med-1" }), false);
    assert.equal(isUncovered(incidents.find((incident) => incident.triage === null)!), false);
    const sum = groupIncidents(placed, overview).reduce((total, group) => total + group.urgent, 0);
    assert.equal(sum, incidents.filter((incident) => isUncovered(incident)).length);
  });

  it("numără corect în română", () => {
    assert.deepEqual([0, 1, 2, 19, 20, 101, 120].map(incidentCount), ["0 incidente", "1 incident", "2 incidente", "19 incidente", "20 de incidente", "101 incidente", "120 de incidente"]);
  });
});

describe("încărcarea în pagini", () => {
  const all = Array.from({ length: PAGE * 2 + 5 }, (_, index) => ({ id: String(index) }));

  it("aduce tot, nu doar prima mie", async () => {
    const { data } = await loadAllPages(async (from, to) => ({ data: all.slice(from, to + 1), error: null }));
    assert.equal(data?.length, all.length);
  });

  it("o pagină căzută înseamnă eroare, nu o listă incompletă", async () => {
    const result = await loadAllPages(async (from, to) => (from === 0 ? { data: all.slice(from, to + 1), error: null } : { data: null, error: "rețea" }));
    assert.deepEqual(result, { data: null, error: "rețea" });
  });
});
