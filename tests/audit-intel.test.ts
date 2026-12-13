import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildRecord } from "@/app/audit/history-model";
import {
  buildAuditReport,
  compareOverview,
  dayWindow,
  defaultFilters,
  festivalTimeline,
  operationalDayOf,
  operationalDays,
  operationalHourIndex,
  overviewOf,
  riskLevel,
  selectRecords,
  teamStats,
  zoneRisk,
} from "@/app/audit/intel/model";
import type { OpsEvent } from "@/lib/field/events";
import type { Incident, IncidentStatus, Severity } from "@/lib/types";

// Decembrie: București = UTC+2.
const at = (iso: string) => new Date(iso).toISOString();

function incident(id: string, opts: { reported: string; severity?: Severity; zone?: string; team?: string; status?: IncidentStatus; steps?: [IncidentStatus, string][]; dept?: "securitate" | "medical" }): Incident {
  const history = [{ at: at(opts.reported), status: "raportat" as IncidentStatus, actor: "Test" }, ...(opts.steps ?? []).map(([status, when]) => ({ at: at(when), status, actor: "Test" }))];
  return {
    id,
    description: "Test",
    zoneId: opts.zone ?? "main-stage",
    photoUrl: null,
    reportedBy: "Test",
    status: opts.status ?? history[history.length - 1].status,
    triage: opts.severity ? { type: "Test", severity: opts.severity, departmentId: opts.dept ?? "securitate", summary: "", actions: [], source: "ai" } : null,
    teamId: opts.team ?? null,
    history,
  };
}

const event = (id: string, incidentId: string, kind: string, teamId: string | null, payload: Record<string, unknown>, when: string): OpsEvent =>
  ({ id, incident_id: incidentId, kind, team_id: teamId, actor: "Test", payload, created_at: at(when) }) as OpsEvent;

describe("ziua operațională", () => {
  it("02:00 noaptea aparține serii precedente; 06:00 începe ziua nouă", () => {
    assert.equal(operationalDayOf(Date.parse("2026-12-13T00:00:00Z")), "2026-12-12"); // 02:00 local
    assert.equal(operationalDayOf(Date.parse("2026-12-13T03:59:00Z")), "2026-12-12"); // 05:59 local
    assert.equal(operationalDayOf(Date.parse("2026-12-13T04:00:00Z")), "2026-12-13"); // 06:00 local
  });
  it("fereastra zilei: 06:00 → 06:00 ora festivalului, și vara (UTC+3)", () => {
    assert.deepEqual(dayWindow("2026-12-12"), { start: Date.parse("2026-12-12T04:00:00Z"), end: Date.parse("2026-12-13T04:00:00Z") });
    assert.equal(dayWindow("2026-07-10").start, Date.parse("2026-07-10T03:00:00Z"));
  });
  it("indexul orei pornește de la ora de start", () => {
    assert.equal(operationalHourIndex(Date.parse("2026-12-12T04:30:00Z")), 0); // 06:30
    assert.equal(operationalHourIndex(Date.parse("2026-12-13T01:00:00Z")), 21); // 03:00
  });
});

describe("raport zilnic", () => {
  const records = [
    buildRecord(incident("A", { reported: "2026-12-12T18:00:00Z", severity: "critica", team: "sec-1", steps: [["analizat", "2026-12-12T18:01:00Z"], ["aprobat", "2026-12-12T18:02:00Z"], ["in_lucru", "2026-12-12T18:06:00Z"], ["rezolvat", "2026-12-12T18:30:00Z"]] }), []),
    buildRecord(incident("B", { reported: "2026-12-13T01:00:00Z", severity: "medie", zone: "camping" }), []), // 03:00, tot 12 dec
    buildRecord(incident("C", { reported: "2026-12-13T10:00:00Z", severity: "scazuta" }), []), // 13 dec
  ];
  it("incidentele de după miezul nopții intră în ziua operațională corectă", () => {
    assert.deepEqual(operationalDays(records), ["2026-12-13", "2026-12-12"]);
    assert.deepEqual(selectRecords(records, defaultFilters("2026-12-12")).map((r) => r.incident.id).sort(), ["A", "B"]);
  });
  it("filtrele de oră, gravitate și zonă", () => {
    const evening = { ...defaultFilters("2026-12-12"), fromHour: 12, toHour: 18 }; // 18:00–24:00
    assert.deepEqual(selectRecords(records, evening).map((r) => r.incident.id), ["A"]);
    assert.deepEqual(selectRecords(records, { ...defaultFilters("2026-12-12"), zone: "camping" }).map((r) => r.incident.id), ["B"]);
    assert.deepEqual(selectRecords(records, { ...defaultFilters("2026-12-12"), severity: "critica" }).map((r) => r.incident.id), ["A"]);
  });
  it("indicatorii vin din date: răspuns 6 min, rezolvare 30 min", () => {
    const o = overviewOf(selectRecords(records, defaultFilters("2026-12-12")));
    assert.equal(o.total, 2);
    assert.equal(o.critical, 1);
    assert.equal(o.resolved, 1);
    assert.equal(o.open, 1);
    assert.deepEqual(o.response, { ms: 6 * 60_000, n: 1 });
    assert.deepEqual(o.resolution, { ms: 30 * 60_000, n: 1 });
  });
  it("același raport la regenerare (determinist, fără duplicate)", () => {
    const a = buildAuditReport(records, defaultFilters("2026-12-12"), Date.parse("2026-12-14T00:00:00Z"));
    const b = buildAuditReport(records, defaultFilters("2026-12-12"), Date.parse("2026-12-14T00:00:00Z"));
    assert.deepEqual(a.overview, b.overview);
    assert.equal(a.final, true);
    assert.equal(buildAuditReport(records, defaultFilters("2026-12-13"), Date.parse("2026-12-13T12:00:00Z")).final, false);
  });
});

describe("comparația cu ziua precedentă", () => {
  const o = (total: number, n = total) => ({ total, critical: 0, high: 0, resolved: 0, open: total, response: { ms: n ? 60_000 : null, n }, resolution: { ms: null, n: 0 }, interventions: 0 });
  it("nu apare când una dintre zile are prea puține date", () => {
    assert.equal(compareOverview(o(5), o(1)).total.delta, null);
    assert.equal(compareOverview(o(5), null).total.delta, null);
    assert.equal(compareOverview(o(5, 5), o(4, 2)).response.delta, null);
  });
  it("apare când ambele zile au suficiente date", () => {
    assert.equal(compareOverview(o(5), o(3)).total.delta, 2);
  });
});

describe("echipe și zone", () => {
  const A = incident("A", { reported: "2026-12-12T18:00:00Z", severity: "critica", team: "sec-1", steps: [["analizat", "2026-12-12T18:01:00Z"], ["aprobat", "2026-12-12T18:02:00Z"], ["in_lucru", "2026-12-12T18:06:00Z"]] });
  const events = [
    event("p1", "A", "ping", "sec-1", { role: "assigned" }, "2026-12-12T18:02:00Z"),
    event("p2", "A", "ping", "sec-2", { role: "reinforcement" }, "2026-12-12T18:02:00Z"),
    event("p3", "A", "ping", "sec-3", { role: "reinforcement" }, "2026-12-12T18:02:00Z"),
    event("r1", "A", "response", "sec-1", { answer: "SOSIT" }, "2026-12-12T18:05:00Z"),
    event("r2", "A", "response", "sec-1", { answer: "INTARIRI" }, "2026-12-12T18:07:00Z"),
    event("r3", "A", "response", "sec-2", { answer: "NU_POT" }, "2026-12-12T18:03:00Z"),
  ];
  const records = [buildRecord(A, events)];
  const stats = Object.fromEntries(teamStats(records).map((team) => [team.teamId, team]));
  it("intervenții, sosire, întăriri, refuzuri și notificări fără răspuns", () => {
    assert.equal(stats["sec-1"].handled, 1);
    assert.equal(stats["sec-1"].interventions, 1);
    assert.deepEqual(stats["sec-1"].arrival, { ms: 3 * 60_000, n: 1 });
    assert.equal(stats["sec-1"].escalated, 1);
    assert.equal(stats["sec-1"].completion, 0);
    assert.equal(stats["sec-2"].declined, 1);
    assert.equal(stats["sec-2"].unanswered, 0);
    assert.equal(stats["sec-3"].unanswered, 1);
    assert.equal(stats["med-1"].completion, null);
  });
  it("riscul zonei: critică = 4 puncte, nivel moderat; zonele fără incidente au risc zero", () => {
    const { zones } = zoneRisk(records);
    const main = zones.find((zone) => zone.zoneId === "main-stage")!;
    assert.equal(main.score, 4);
    assert.equal(main.level, "moderate");
    assert.equal(zones.find((zone) => zone.zoneId === "camping")!.level, "none");
    assert.equal(riskLevel(13), "critical");
  });
  it("cronologia e în ordine și nu conține pași inventați", () => {
    const list = festivalTimeline(records, defaultFilters("2026-12-12"), { incidentId: "all", kinds: null });
    const times = list.map((entry) => entry.item.ms as number);
    assert.deepEqual(times, [...times].sort((a, b) => a - b));
    assert.ok(list.every((entry) => entry.record.incident.id === "A"));
    assert.equal(festivalTimeline(records, defaultFilters("2026-12-12"), { incidentId: "all", kinds: ["arrival"] }).length, 1);
  });
});

describe("AI: verificarea pe server", async () => {
  const { verifyInsights } = await import("@/lib/ai/server/audit-insights");
  const facts = { overview: { total: 7, critical: 2, response_min: 6 }, zones: [{ id: "zone:main-stage", incidents: 4 }], evidence_ids: ["overview", "zone:main-stage"] };
  const item = (detail: string, evidence: string[]) => ({ title: "Zona principală", detail, basis: "fact" as const, evidence });
  it("păstrează concluziile cu dovezi și numere din date", () => {
    const out = verifyInsights({ summary: { text: "7 incidente, 2 critice.", evidence: ["overview"] }, problems: [item("4 incidente la scenă, răspuns 6 min.", ["zone:main-stage"])], team_performance: [], recommendations: [], data_gaps: [] }, facts);
    assert.equal(out.problems.length, 1);
    assert.equal(out.summary.text, "7 incidente, 2 critice.");
    assert.equal(out.rejected.length, 0);
  });
  it("elimină numerele inventate și concluziile fără dovezi", () => {
    const out = verifyInsights(
      {
        summary: { text: "Creștere de 35% față de ieri.", evidence: ["overview"] },
        problems: [item("12 incidente la scenă.", ["zone:main-stage"]), item("Problemă fără dovadă.", ["zone:inexistenta"])],
        team_performance: [],
        recommendations: [{ action: "Suplimentați securitatea", reason: "4 incidente la scenă", evidence: ["zone:main-stage"] }],
        data_gaps: [],
      },
      facts,
    );
    assert.equal(out.summary.text, "");
    assert.equal(out.problems.length, 0);
    assert.equal(out.recommendations.length, 1);
    assert.equal(out.rejected.length, 3);
  });
});

describe("export Excel", async () => {
  const { buildXlsx, crc32 } = await import("@/app/audit/intel/xlsx");
  it("CRC32 corect (vector standard)", () => {
    assert.equal(crc32(new TextEncoder().encode("123456789")), 0xcbf43926);
  });
  it("un fișier ZIP valid cu câte o foaie per secțiune", () => {
    const bytes = buildXlsx([
      { name: "Overview", rows: [["Indicator", "Valoare"], ["Total", 3]] },
      { name: "Incidents", rows: [["ID"], ["INC-1"]] },
    ]);
    assert.equal(new DataView(bytes.buffer).getUint32(0, true), 0x04034b50);
    const text = new TextDecoder().decode(bytes);
    assert.ok(text.includes("xl/worksheets/sheet2.xml"));
    assert.ok(text.includes('<v>3</v>'), "numerele rămân numere");
    assert.ok(text.includes("autoFilter"), "filtru automat pe foi");
  });
});
