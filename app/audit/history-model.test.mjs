// Teste pentru calculele Istoricului. Rulare: node --test app/audit/history-model.test.mjs
// Node 24 rulează direct fișierele .ts (elimină tipurile); hook-ul de mai jos completează
// extensia .ts la importurile relative fără extensie, ca în proiect.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !specifier.endsWith(".ts")) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});

const model = await import("./history-model.ts");
const { availableDays, buildDailyReview, buildHistory, buildTimeline, dayKeyOf, matchesFilters, EMPTY_FILTERS, reporterCategory } = model;

const OPTIONS = { decisionDeadlineMs: 2 * 60_000 };

function incident(overrides = {}) {
  return {
    id: "inc-1",
    description: "Coadă mare [Aglomerație]: lumea împinge la intrare",
    zoneId: "poarta-a",
    photoUrl: null,
    reportedBy: "Ana",
    status: "raportat",
    triage: null,
    teamId: null,
    history: [{ at: "2026-12-12T12:00:00Z", status: "raportat", actor: "Ana" }],
    ...overrides,
  };
}

const triage = (overrides = {}) => ({
  type: "Aglomerație",
  severity: "ridicata",
  departmentId: "securitate",
  summary: "Coadă blocată",
  actions: ["Deschideți culoarul"],
  source: "ai",
  ...overrides,
});

function event(overrides = {}) {
  return { id: "ev-1", incident_id: "inc-1", kind: "ping", team_id: "sec-1", actor: "Manager", payload: {}, created_at: "2026-12-12T12:01:00Z", ...overrides };
}

const resolvedIncident = incident({
  status: "rezolvat",
  triage: triage(),
  teamId: "sec-1",
  history: [
    { at: "2026-12-12T12:00:00Z", status: "raportat", actor: "Ana" },
    { at: "2026-12-12T12:00:05Z", status: "analizat", actor: "AI" },
    { at: "2026-12-12T12:05:05Z", status: "aprobat", actor: "Manager" },
    { at: "2026-12-12T12:10:00Z", status: "in_lucru", actor: "Securitate Intrări" },
    { at: "2026-12-12T12:30:00Z", status: "rezolvat", actor: "Securitate Intrări" },
  ],
});

test("set de date gol", () => {
  const data = buildHistory([], []);
  assert.deepEqual(data.records, []);
  assert.deepEqual(availableDays(data.records), []);
  const review = buildDailyReview(data.records, "2026-12-12", OPTIONS);
  assert.equal(review.overview.total, 0);
  assert.equal(review.overview.resolution.averageMs, null);
  assert.equal(review.overview.resolution.sample, 0);
  assert.deepEqual(review.insights, []);
  assert.equal(review.trend, null);
});

test("ziua se calculează în fusul festivalului (Europe/Bucharest)", () => {
  assert.equal(dayKeyOf(Date.parse("2026-12-12T22:30:00Z")), "2026-12-13");
  assert.equal(dayKeyOf(Date.parse("2026-07-10T21:30:00Z")), "2026-07-11"); // ora de vară, UTC+3
  assert.equal(dayKeyOf(Date.parse("2026-07-10T20:59:00Z")), "2026-07-10");
  assert.equal(dayKeyOf(null), null);
  assert.equal(dayKeyOf(Number.NaN), null);
});

test("categoria vine doar din alegerea raportorului, cu corespondență exactă", () => {
  assert.deepEqual(reporterCategory("Coadă [Aglomerație]: text"), { id: "crowd", reporterLabel: "Aglomerație" });
  assert.deepEqual(reporterCategory("Scurt [Curățenie]: text"), { id: "sanitary", reporterLabel: "Curățenie" });
  assert.deepEqual(reporterCategory("Ploaie [Vreme]: text"), { id: null, reporterLabel: "Vreme" });
  assert.deepEqual(reporterCategory("fără categorie: text"), { id: null, reporterLabel: null });
  assert.deepEqual(reporterCategory("Ceva [Necunoscut]: text"), { id: null, reporterLabel: null });
  assert.deepEqual(reporterCategory(""), { id: null, reporterLabel: null });
});

test("timpi: răspuns și rezolvare doar din timpi reali", () => {
  const [record] = buildHistory([resolvedIncident], []).records;
  assert.equal(record.resolved, true);
  assert.equal(record.responseMs, 10 * 60_000);
  assert.equal(record.resolutionMs, 30 * 60_000);
  assert.equal(record.decisionMs, 5 * 60_000);
  assert.equal(record.departmentId, "securitate");
  assert.equal(record.category.id, "crowd");
});

test("un incident nu e rezolvat fără statusul rezolvat", () => {
  const stuck = incident({
    status: "in_lucru",
    triage: triage(),
    teamId: "sec-1",
    // intrare „rezolvat” fără ca statusul real să fie rezolvat: nu contează
    history: [...resolvedIncident.history],
  });
  const [record] = buildHistory([stuck], []).records;
  assert.equal(record.resolved, false);
  assert.equal(record.resolvedAt, null);
  assert.equal(record.resolutionMs, null);
});

test("timpi lipsă sau invalizi: nimic nu se calculează", () => {
  const broken = incident({
    status: "rezolvat",
    triage: triage(),
    teamId: "sec-1",
    history: [
      { at: "nu e o dată", status: "raportat", actor: "Ana" },
      { at: "2026-12-12T12:30:00Z", status: "rezolvat", actor: "Securitate Intrări" },
    ],
  });
  const [record] = buildHistory([broken], []).records;
  // ora raportării lipsește: nu o înlocuim cu altă oră, deci nici ziua și nici duratele nu se calculează
  assert.equal(record.reportedAt, null);
  assert.equal(record.reportDay, null);
  assert.equal(record.resolved, true);
  assert.equal(record.resolvedAt, Date.parse("2026-12-12T12:30:00Z"));
  assert.equal(record.resolutionMs, null);
  assert.equal(record.responseMs, null);

  const noHistory = incident({ id: "inc-2", history: [] });
  const [empty] = buildHistory([noHistory], []).records;
  assert.equal(empty.reportedAt, null);
  assert.equal(empty.reportDay, null);
  assert.equal(empty.responseMs, null);
  assert.deepEqual(empty.timeline, []);

  const reversed = incident({
    id: "inc-3",
    status: "rezolvat",
    history: [
      { at: "2026-12-12T12:00:00Z", status: "raportat", actor: "Ana" },
      { at: "2026-12-12T11:00:00Z", status: "rezolvat", actor: "X" },
    ],
  });
  assert.equal(buildHistory([reversed], []).records[0].resolutionMs, null); // durată negativă = indisponibilă
});

test("înregistrare incompletă: fără analiză, departament sau severitate", () => {
  const [record] = buildHistory([incident({ description: "doar text" })], []).records;
  assert.equal(record.departmentId, null);
  assert.equal(record.severity, null);
  assert.equal(record.category.id, null);
  const review = buildDailyReview([record], "2026-12-12", OPTIONS);
  assert.equal(review.categories[0].id, null);
  assert.equal(review.categories[0].severity.none, 1);
  assert.equal(review.departments[0].id, null);
  assert.ok(review.insights.some((item) => item.kind === "not_analyzed"));
});

test("aprobarea din istoric și decizia din jurnal devin un singur pas", () => {
  const events = [
    event({ id: "ai", kind: "ai_analysis", team_id: null, actor: "AI · model", payload: { ok: true, mode: "INITIAL_TRIAGE", analysis: { severity: "HIGH" } }, created_at: "2026-12-12T12:00:04Z" }),
    event({ id: "dec", kind: "manager_decision", team_id: "sec-1", actor: "Sistem · dispecerat automat", payload: { decision: "AUTO_DISPATCH", team_id: "sec-1", reasons: ["Cea mai apropiată"] }, created_at: "2026-12-12T12:05:05.500Z" }),
    event({ id: "ping", kind: "ping", created_at: "2026-12-12T12:05:06Z", payload: { wave: 1, role: "assigned" } }),
  ];
  const timeline = buildTimeline(resolvedIncident, events);
  const approved = timeline.filter((item) => item.status === "aprobat" || item.decision === "AUTO_DISPATCH");
  assert.equal(approved.length, 1);
  assert.equal(approved[0].at, "2026-12-12T12:05:05Z"); // ora din history se păstrează
  assert.equal(approved[0].eventAt, "2026-12-12T12:05:05.500Z");
  assert.equal(approved[0].actor, "Sistem · dispecerat automat");
  assert.deepEqual(approved[0].sources, ["incidents.history", "incident_events"]);
  assert.equal(timeline.filter((item) => item.kind === "ai_analysis" || item.status === "analizat").length, 1);
  assert.equal(timeline.length, 6); // 5 pași din history + ping
  const order = timeline.map((item) => item.ms);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

test("o decizie departe în timp nu se unește cu aprobarea", () => {
  const far = event({ id: "dec", kind: "manager_decision", payload: { decision: "APPROVE" }, created_at: "2026-12-12T14:00:00Z" });
  const timeline = buildTimeline(resolvedIncident, [far]);
  assert.equal(timeline.length, 6);
  assert.ok(timeline.some((item) => item.kind === "decision"));
});

test("evenimente duplicate și evenimente fără incident", () => {
  const ping = event({ id: "same" });
  const data = buildHistory([resolvedIncident], [ping, { ...ping }, event({ id: "orphan", incident_id: "lipsa" })]);
  assert.equal(data.duplicateEvents, 1);
  assert.equal(data.orphanEvents, 1);
  assert.equal(data.records[0].timeline.filter((item) => item.kind === "ping").length, 1);
});

test("filtrele registrului", () => {
  const { records } = buildHistory([resolvedIncident, incident({ id: "abc-2", description: "x" })], []);
  const only = (filters) => records.filter((record) => matchesFilters(record, { ...EMPTY_FILTERS, ...filters })).map((r) => r.incident.id);
  assert.deepEqual(only({ category: "crowd" }), ["inc-1"]);
  assert.deepEqual(only({ category: "none" }), ["abc-2"]);
  assert.deepEqual(only({ department: "none" }), ["abc-2"]);
  assert.deepEqual(only({ severity: "ridicata" }), ["inc-1"]);
  assert.deepEqual(only({ status: "rezolvat" }), ["inc-1"]);
  assert.deepEqual(only({ query: "ABC" }), ["abc-2"]);
  assert.deepEqual(only({ from: "2026-12-13" }), []);
  assert.equal(only({ from: "2026-12-12", to: "2026-12-12" }).length, 2);
});

test("Daily Review: incident pe mai multe zile, intervenții și întârzieri", () => {
  const multiDay = incident({
    id: "INC-104",
    status: "rezolvat",
    triage: triage({ severity: "critica" }),
    teamId: "sec-1",
    history: [
      { at: "2026-07-10T18:42:00Z", status: "raportat", actor: "Personal acces" },
      { at: "2026-07-10T18:42:08Z", status: "analizat", actor: "AI" },
      { at: "2026-12-12T10:12:20Z", status: "aprobat", actor: "Manager" },
      { at: "2026-12-12T12:41:57Z", status: "in_lucru", actor: "Securitate Intrări" },
      { at: "2026-12-12T13:34:35Z", status: "rezolvat", actor: "Securitate Intrări" },
    ],
  });
  const open = incident({ id: "open-1", status: "analizat", triage: triage(), history: [
    { at: "2026-12-12T15:00:00Z", status: "raportat", actor: "Ana" },
    { at: "2026-12-12T15:00:05Z", status: "analizat", actor: "AI" },
  ] });
  const events = [
    event({ id: "r1", incident_id: "open-1", kind: "response", payload: { answer: "NU_POT" }, created_at: "2026-12-12T15:01:00Z" }),
    event({ id: "c1", incident_id: "inc-1", kind: "claim", team_id: "sec-2", created_at: "2026-12-12T12:15:00Z" }),
    event({ id: "f1", incident_id: "open-1", kind: "ai_analysis", team_id: null, payload: { ok: false, reason: "timeout" }, created_at: "2026-12-12T15:02:00Z" }),
  ];
  const { records } = buildHistory([multiDay, resolvedIncident, open], events);
  assert.deepEqual(availableDays(records), ["2026-12-12", "2026-07-10"]);

  const july = buildDailyReview(records, "2026-07-10", OPTIONS);
  assert.equal(july.overview.total, 1);
  assert.equal(july.overview.resolved, 1);
  assert.equal(july.overview.resolvedSameDay, 0);
  assert.equal(july.overview.resolvedLater, 1);
  assert.equal(july.overview.interventions, 0); // intervenția a început abia în decembrie
  assert.ok(july.insights.some((item) => item.kind === "slow_decision"));

  const december = buildDailyReview(records, "2026-12-12", OPTIONS);
  assert.equal(december.overview.total, 2);
  assert.equal(december.overview.resolved, 1);
  assert.equal(december.overview.open, 1);
  assert.equal(december.overview.resolution.sample, 1);
  assert.equal(december.overview.resolution.averageMs, 30 * 60_000);
  // INC-104 (sec-1) + inc-1 (sec-1 alocat, sec-2 întărire)
  assert.equal(december.overview.interventions, 3);
  assert.deepEqual(december.carriedOver.map((record) => record.incident.id), ["INC-104"]);
  // cronologia zilei include și evenimentele incidentului venit din iulie
  assert.ok(december.timeline.some((item) => item.incidentId === "INC-104" && item.kind === "resolution"));
  assert.ok(december.timeline.every((item) => dayKeyOf(item.ms) === "2026-12-12"));
  const kinds = december.insights.map((item) => item.kind);
  for (const kind of ["recurring_type", "problem_zone", "unresolved", "awaiting_decision", "slow_decision", "ai_failure", "declined"]) {
    assert.ok(kinds.includes(kind), `lipsește ${kind}`);
  }
  for (const insight of december.insights) assert.ok(insight.incidentIds.length > 0, "fiecare observație trimite la incidente reale");
  assert.deepEqual(december.trend.days, ["2026-07-10", "2026-12-12"]);

  const department = december.departments.find((row) => row.id === "securitate");
  assert.equal(department.total, 2);
  assert.equal(department.assigned, 1);
  assert.equal(department.response.sample, 1);
});

test("SOSIT: timpul real de sosire doar din confirmarea echipei alocate, cu oră validă", () => {
  const { firstArrival } = model;
  const events = [
    // sosirea altei echipe nu contează pentru echipa alocată
    event({ id: "s0", kind: "response", team_id: "sec-9", payload: { answer: "SOSIT" }, created_at: "2026-12-12T12:06:00Z" }),
    event({ id: "s1", kind: "response", team_id: "sec-1", payload: { answer: "SOSIT" }, created_at: "2026-12-12T12:08:05Z" }),
    // un al doilea SOSIT al aceleiași echipe nu mută ora primei sosiri
    event({ id: "s2", kind: "response", team_id: "sec-1", payload: { answer: "SOSIT" }, created_at: "2026-12-12T12:20:00Z" }),
  ];
  const [record] = buildHistory([resolvedIncident], events).records;
  assert.equal(record.arrivedAt, Date.parse("2026-12-12T12:08:05Z"));
  assert.equal(record.arrivalMs, 8 * 60_000 + 5_000);
  assert.equal(record.travelMs, 3 * 60_000); // aprobat 12:05:05 → sosit 12:08:05
  assert.equal(record.timeline.filter((item) => item.kind === "arrival").length, 3);
  assert.equal(record.interventions[0].arrivedAt, Date.parse("2026-12-12T12:08:05Z"));
  assert.equal(firstArrival(record.timeline, null), null);

  const review = buildDailyReview([record], "2026-12-12", OPTIONS);
  assert.equal(review.overview.arrival.sample, 1);
  assert.equal(review.departments[0].arrival.averageMs, 8 * 60_000 + 5_000);
});

test("SOSIT fără oră validă sau fără echipă alocată: nimic nu se calculează", () => {
  const noTime = event({ id: "s1", kind: "response", team_id: "sec-1", payload: { answer: "SOSIT" }, created_at: "nu e o dată" });
  const [record] = buildHistory([resolvedIncident], [noTime]).records;
  assert.equal(record.arrivedAt, null);
  assert.equal(record.arrivalMs, null);
  assert.equal(record.travelMs, null);

  const unassigned = incident({ status: "analizat", triage: triage() });
  const arrived = event({ id: "s2", kind: "response", team_id: "sec-1", payload: { answer: "SOSIT" }, created_at: "2026-12-12T12:08:00Z" });
  const [other] = buildHistory([unassigned], [arrived]).records;
  assert.equal(other.arrivalMs, null);
  assert.equal(buildDailyReview([other], "2026-12-12", OPTIONS).overview.arrival.sample, 0);
});

test("localizarea pe hartă: pin exact, doar zonă sau zonă necunoscută, fără coordonate inventate", () => {
  const zones = new Set(["poarta-a", "main-stage"]);
  assert.deepEqual(model.mapLocation(incident({ position: { x: 50, y: 58 } }), zones), { kind: "exact", zoneId: "poarta-a", x: 50, y: 58 });
  assert.deepEqual(model.mapLocation(incident({ position: null }), zones), { kind: "zone", zoneId: "poarta-a" });
  assert.deepEqual(model.mapLocation(incident(), zones), { kind: "zone", zoneId: "poarta-a" });
  assert.deepEqual(model.mapLocation(incident({ position: { x: Number.NaN, y: 3 } }), zones), { kind: "zone", zoneId: "poarta-a" });
  assert.deepEqual(model.mapLocation(incident({ zoneId: "medical-plaja" }), zones), { kind: "unknown_zone", zoneId: "medical-plaja" });
});
