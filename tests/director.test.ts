import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { statusReachedAt } from "@/app/command-center/metrics";
import { DIRECTOR, applyDraft, cleanDraft, draftProblem, teamChanges, type DirectorDraft } from "@/lib/director";
import { dispatchedTeamIds } from "@/lib/dispatch/plan";
import { hasArrived, withoutRecalled, type OpsEvent } from "@/lib/field/events";
import type { Incident } from "@/lib/types";

const at = "2026-12-15T12:00:00Z";
const incident = (over: Partial<Incident> = {}): Incident => ({
  id: "A",
  description: "Un om a căzut",
  zoneId: "medical",
  position: { x: 1, y: 2 },
  photoUrl: null,
  reportedBy: "Test",
  status: "in_lucru",
  triage: { type: "Cădere", severity: "critica", departmentId: "medical", summary: "S", actions: ["a"], source: "ai" },
  teamId: "med-1",
  history: [{ at: "2026-12-15T10:00:00Z", status: "raportat", actor: "Test" }],
  ...over,
});
const draft = (from: Incident, over: Partial<DirectorDraft> = {}): DirectorDraft =>
  cleanDraft({ description: from.description, zoneId: from.zoneId, triage: from.triage, status: from.status, teamId: from.teamId, ...over });
const event = (kind: OpsEvent["kind"], teamId: string, payload: Record<string, unknown> = {}): OpsEvent => ({
  id: Math.random().toString(),
  incident_id: "A",
  kind,
  team_id: teamId,
  actor: "Test",
  payload,
  created_at: at,
});
const changes = (before: Incident, over: Partial<DirectorDraft>, events: OpsEvent[] = []) =>
  teamChanges(before, applyDraft(before, draft(before, over), at), events);

describe("directorul operațional", () => {
  it("schimbă echipa: cea veche e chemată înapoi, cea nouă e trimisă", () => {
    assert.deepEqual(changes(incident(), { teamId: "med-2", status: "aprobat" }), { recall: ["med-1"], send: "med-2" });
  });

  it("modificarea textului nu atinge echipa și nu adaugă un pas în istoric", () => {
    const before = incident();
    const after = applyDraft(before, draft(before, { description: "Doi oameni au căzut" }), at);
    assert.equal(after.history.length, before.history.length);
    assert.deepEqual(after.position, before.position);
    assert.deepEqual(teamChanges(before, after, []), { recall: [], send: null });
  });

  it("întors la aprobare: pleacă și echipa principală, și sprijinul", () => {
    const result = changes(incident(), { status: "analizat" }, [event("ping", "sec-1")]);
    assert.deepEqual(result, { recall: ["med-1", "sec-1"], send: null });
  });

  it("redeschis cu aceeași echipă: ea e chemată din nou", () => {
    assert.deepEqual(changes(incident({ status: "rezolvat" }), { status: "aprobat" }), { recall: ["med-1"], send: "med-1" });
  });

  it("închis: nimeni nu e trimis", () => {
    assert.deepEqual(changes(incident(), { status: "rezolvat" }), { recall: [], send: null });
  });

  it("zona nouă șterge pinul, iar schimbarea de stare e semnată de director", () => {
    const before = incident();
    const after = applyDraft(before, draft(before, { zoneId: "camping", status: "rezolvat" }), at);
    assert.equal(after.position, null);
    assert.deepEqual(after.history.at(-1), { at, status: "rezolvat", actor: DIRECTOR });
  });

  it("refuză stări imposibile", () => {
    assert.ok(draftProblem(draft(incident(), { teamId: null })));
    assert.ok(draftProblem(draft(incident(), { triage: null })));
    assert.ok(draftProblem(draft(incident(), { description: "  " })));
    assert.equal(draftProblem(draft(incident({ triage: null, teamId: null }), { status: "rezolvat" })), null);
  });

  it("o echipă retrasă dispare de la incident și poate fi trimisă din nou", () => {
    const before = [event("ping", "med-1"), event("response", "med-1", { answer: "SOSIT" }), event("ping", "sec-1")];
    const recalled = [...before, event("manager_decision", "med-1", { decision: "RECALL" })];
    const target = incident({ teamId: "med-2" });
    assert.deepEqual(dispatchedTeamIds(withoutRecalled(recalled), target), ["med-2", "sec-1"]);
    const again = withoutRecalled([...recalled, event("ping", "med-1")]);
    assert.ok(dispatchedTeamIds(again, target).includes("med-1"));
    assert.equal(hasArrived(again, "A", "med-1"), false);
  });

  it("ora rezolvării e ultima, după o redeschidere", () => {
    const history = ["10", "11", "12"].map((hour, index) => ({ at: `2026-12-15T${hour}:00:00Z`, status: index === 1 ? ("aprobat" as const) : ("rezolvat" as const), actor: "T" }));
    assert.equal(statusReachedAt(incident({ history }), "rezolvat"), Date.parse("2026-12-15T12:00:00Z"));
  });
});
