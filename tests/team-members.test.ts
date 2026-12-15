import assert from "node:assert/strict";
import { it } from "node:test";
import { TEAMS } from "@/lib/mock-data";
import { membersOf } from "@/lib/team-members";

it("fiecare echipă are membri, un singur șef și nicio persoană în două echipe", () => {
  const names = TEAMS.flatMap((team) => {
    const members = membersOf(team.id);
    assert.ok(members.length >= 2, team.id);
    assert.deepEqual(members.map(({ lead }) => lead), members.map((_, index) => index === 0));
    return members.map(({ name }) => name);
  });
  assert.equal(new Set(names).size, names.length);
  assert.deepEqual(membersOf("nu-exista"), []);
});

it("persoana conectată apare în echipa ei, fără doi șefi", () => {
  const asLead = membersOf("med-1", { name: "Ana", lead: true });
  assert.equal(asLead.length, membersOf("med-1").length);
  assert.deepEqual(asLead.filter(({ lead }) => lead), [{ name: "Ana", title: "Lider clinic", lead: true }]);
  const asStaff = membersOf("sec-1", { name: "Ana", lead: false });
  assert.equal(asStaff.length, membersOf("sec-1").length + 1);
  assert.deepEqual(asStaff.at(-1), { name: "Ana", title: "Agent de securitate", lead: false });
});
