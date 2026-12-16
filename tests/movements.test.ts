import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { placeIncidents, placeTeams, routeFromPoint, PATH_NODES } from "@/components/map-3d/layout";
import { teamMovements, teamsOnSite } from "@/components/map-3d/movements";
import type { OpsEvent } from "@/lib/field/events";
import type { Incident, Severity } from "@/lib/types";

let count = 0;
const event = (incidentId: string, teamId: string, kind: OpsEvent["kind"], answer?: string): OpsEvent => ({
  id: `E${++count}`,
  incident_id: incidentId,
  kind,
  team_id: teamId,
  actor: "Test",
  payload: answer ? { answer } : {},
  created_at: new Date(Date.UTC(2026, 11, 15, 10, 0, count)).toISOString(),
});
const incident = (id: string, zoneId: string, teamId: string | null, severity: Severity = "ridicata", extra: Partial<Incident> = {}): Incident => ({
  id,
  description: "Test",
  zoneId,
  photoUrl: null,
  reportedBy: "Test",
  status: "aprobat",
  triage: { type: "Test", severity, departmentId: "medical", summary: "", actions: [], source: "demo" },
  teamId,
  history: [{ at: "2026-12-15T10:00:00Z", status: "raportat", actor: "Test" }],
  ...extra,
});
const move = (incidents: Incident[], events: OpsEvent[] = [], own: Parameters<typeof teamMovements>[3] = null) =>
  teamMovements(placeIncidents(incidents).placed, placeTeams(), events, own);

describe("traseele echipelor", () => {
  it("echipa trimisă are traseu de la postul ei până la pinul exact", () => {
    const [movement, ...rest] = move([incident("A", "food-court", "med-1", "ridicata", { position: { x: 60, y: 40 } })]);
    assert.equal(rest.length, 0);
    assert.equal(movement.team.id, "med-1");
    assert.deepEqual(movement.points[0], [36, 37.5]);
    assert.deepEqual(movement.points.at(-1), [60, 40]);
    assert.ok(movement.meters > 300 && movement.meters < 450, String(movement.meters));
  });

  it("fără traseu înainte de aprobare și după rezolvare", () => {
    assert.equal(move([incident("A", "food-court", null, "ridicata", { status: "analizat" })]).length, 0);
    assert.equal(move([incident("A", "food-court", "med-1", "ridicata", { status: "rezolvat" })]).length, 0);
  });

  it("traseul dispare când echipa a ajuns", () => {
    const task = incident("A", "food-court", "med-1", "ridicata", { status: "in_lucru" });
    assert.equal(move([task]).length, 1);
    const arrived = [event("A", "med-1", "response", "SOSIT")];
    assert.equal(move([task], arrived).length, 0);
    const { placed } = placeIncidents([task]);
    assert.deepEqual(teamsOnSite(placed, placeTeams(), arrived).map(({ team, incidentId }) => [team.id, incidentId]), [["med-1", "A"]]);
    assert.equal(teamsOnSite(placed, placeTeams(), []).length, 0);
  });

  it("după refuz, echipa principală nu mai e desenată pe drum", () => {
    const task = incident("A", "food-court", "med-1");
    assert.equal(move([task])[0].confirmed, false);
    assert.equal(move([task], [event("A", "med-1", "response", "POT")])[0].confirmed, true);
    assert.equal(move([task], [event("A", "med-1", "response", "NU_POT")]).length, 0);
  });

  it("sprijinul are și el traseu, până refuză", () => {
    const task = incident("A", "food-court", "med-1");
    const ping = event("A", "sec-1", "ping");
    assert.deepEqual(move([task], [ping]).map(({ team }) => team.id).sort(), ["med-1", "sec-1"]);
    assert.deepEqual(move([task], [ping, event("A", "sec-1", "response", "NU_POT")]).map(({ team }) => team.id), ["med-1"]);
  });

  it("o echipă cu două sarcini merge la cea mai gravă", () => {
    const tasks = [incident("A", "food-court", "med-1", "medie", { status: "in_lucru" }), incident("B", "camping", "med-1", "critica")];
    assert.deepEqual(move(tasks).map(({ incidentId }) => incidentId), ["B"]);
    assert.equal(move(tasks, [event("B", "med-1", "response", "SOSIT")]).length, 0);
  });

  it("incident în zona postului: linie directă", () => {
    const [movement] = move([incident("A", "main-stage", "med-2")]);
    assert.deepEqual(movement.points, [[50, 17], [50, 11]]);
  });

  it("echipa telefonului pornește din poziția GPS", () => {
    const task = incident("A", "food-court", "med-1");
    const [movement] = move([task], [], { teamId: "med-1", point: [51, 45] });
    assert.deepEqual(movement.points.slice(0, 3), [[51, 45], [50, 45], PATH_NODES.c34]);
    const [other] = move([task], [], { teamId: "sec-1", point: [51, 45] });
    assert.deepEqual(other.points[0], [36, 37.5]);
  });

  it("de la GPS se merge pe direcția scurtă, nu înapoi", () => {
    assert.deepEqual(routeFromPoint([55, 33], "food-court"), [[55, 33], [55, 34], PATH_NODES.fc34, [66, 36.5]]);
  });
});
