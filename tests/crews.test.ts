import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { recommendTeam, summarize, teamWorkload } from "@/app/command-center/metrics";
import { busyTeamIds, crewsOf, isUncovered, type CrewEvent } from "@/lib/dispatch/crews";
import { TEAMS, ZONES } from "@/lib/mock-data";
import type { Incident, IncidentStatus } from "@/lib/types";

const at = (minute: number) => `2026-12-16T18:${String(minute).padStart(2, "0")}:00Z`;
const incident = (id: string, status: IncidentStatus, teamId: string | null, startedAt = 5): Incident => ({
  id,
  description: "Test",
  zoneId: "food-court",
  photoUrl: null,
  reportedBy: "Test",
  status,
  triage: { type: "Test", severity: "critica", departmentId: "medical", summary: "", actions: [], source: "manual" },
  teamId,
  history: [
    { at: at(0), status: "raportat", actor: "Test" },
    ...(status === "analizat" ? [] : [{ at: at(1), status: "aprobat" as const, actor: "Test" }]),
    ...(status === "in_lucru" ? [{ at: at(startedAt), status, actor: "Test" }] : []),
  ],
});
const event = (incidentId: string, teamId: string, answer: string | null, minute: number): CrewEvent => ({
  incident_id: incidentId,
  team_id: teamId,
  kind: answer ? "response" : "ping",
  payload: answer ? { answer } : {},
  created_at: at(minute),
});
const states = (item: Incident, events: CrewEvent[] = []) => crewsOf(item, events).map(({ teamId, state }) => `${teamId}:${state}`);

describe("echipele trimise", () => {
  const sent = incident("A", "aprobat", "med-1");

  it("trimisă, confirmată, ajunsă", () => {
    assert.deepEqual(states(sent), ["med-1:trimisa"]);
    assert.equal(crewsOf(sent)[0].since, at(1));
    assert.deepEqual(states(sent, [event("A", "med-1", "POT", 2)]), ["med-1:confirmata"]);
    assert.deepEqual(states(sent, [event("A", "med-1", "SOSIT", 3), event("A", "med-1", "INTARIRI", 4)]), ["med-1:ajunsa"]);
  });

  it("un critic refuzat rămâne descoperit până vine altcineva", () => {
    const refused = [event("A", "med-1", "NU_POT", 2)];
    assert.equal(isUncovered(incident("A", "analizat", null)), true);
    assert.equal(isUncovered(sent), false);
    assert.equal(isUncovered(sent, refused), true);
    assert.equal(isUncovered(sent, [...refused, event("A", "med-2", null, 3)]), false);
    assert.equal(isUncovered(sent, [...refused, event("A", "med-1", "POT", 3)]), false);
  });

  it("dacă a pornit după refuz, vine", () => {
    const refused = [event("A", "med-1", "NU_POT", 2)];
    assert.deepEqual(states(incident("A", "in_lucru", "med-1", 5), refused), ["med-1:confirmata"]);
    assert.deepEqual(states(incident("A", "in_lucru", "med-1", 1), refused), []);
  });

  it("refuzul de la alt incident nu contează aici", () => {
    assert.deepEqual(states(sent, [event("B", "med-1", "NU_POT", 2)]), ["med-1:trimisa"]);
  });

  it("sprijinul e ocupat peste tot: cifre, bandă și recomandare", () => {
    const support = [event("A", "med-2", null, 2)];
    assert.deepEqual([...busyTeamIds([sent], support)].sort(), ["med-1", "med-2"]);
    assert.equal(summarize([sent], TEAMS, 0, support).teamsFree, TEAMS.length - 2);
    assert.deepEqual(teamWorkload(TEAMS, [sent], support).find(({ team }) => team.id === "med-2")?.activeIncidentIds, ["A"]);
    const fresh = incident("B", "analizat", null);
    assert.ok(!["med-1", "med-2"].includes(recommendTeam(fresh, TEAMS, ZONES, [sent, fresh], support)!.teamId));
    assert.deepEqual([...busyTeamIds([sent], [...support, event("A", "med-2", "OCUPAT", 3)])], ["med-1"]);
  });
});
