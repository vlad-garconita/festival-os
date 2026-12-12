import assert from "node:assert/strict";
import { it } from "node:test";
import { summarize } from "@/app/command-center/metrics";
import type { Incident } from "@/lib/types";

const now = Date.parse("2026-12-12T18:00:00Z");
const resolved = (id: string, reported: string, approved: string, closed: string): Incident => ({
  id,
  description: "Test",
  zoneId: "poarta-a",
  photoUrl: null,
  reportedBy: "Test",
  status: "rezolvat",
  triage: null,
  teamId: "sec-1",
  history: [
    { at: reported, status: "raportat", actor: "Test" },
    { at: approved, status: "aprobat", actor: "Manager" },
    { at: closed, status: "rezolvat", actor: "sec-1" },
  ],
});

it("timpii medii ignoră incidentele raportate acum mai mult de 24 h", () => {
  const today = resolved("A", "2026-12-12T17:00:00Z", "2026-12-12T17:02:00Z", "2026-12-12T17:20:00Z");
  const july = resolved("B", "2026-07-10T18:42:00Z", "2026-12-12T10:12:00Z", "2026-12-12T13:34:00Z");
  const summary = summarize([today, july], [], now);
  assert.equal(summary.avgTimeToApproval, 2 * 60_000);
  assert.equal(summary.avgTimeToResolution, 20 * 60_000);
  assert.equal(summary.resolved, 2);
  assert.equal(summarize([july], [], now).avgTimeToApproval, null);
});
