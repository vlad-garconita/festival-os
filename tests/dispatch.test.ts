import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canJoinCall, roomState } from "@/lib/call/access";
import { committedElsewhere, dispatchStage, dispatchedTeamIds, needsAutoDispatch, planDispatch, requiredDepartments } from "@/lib/dispatch/plan";
import { adviceFor } from "@/lib/emergency-advice";
import { escalationOf } from "@/lib/hierarchy";
import type { DepartmentId, Incident, Severity } from "@/lib/types";

function incident(over: Partial<Incident> & { severity?: Severity; department?: DepartmentId; type?: string } = {}): Incident {
  const { severity = "critica", department = "securitate", type = "Aglomerație", ...rest } = over;
  return {
    id: "INC-T1",
    description: "Lumea împinge la gard, presiune mare.",
    zoneId: "poarta-a",
    photoUrl: null,
    reportedBy: "Test",
    status: "analizat",
    triage: { type, severity, departmentId: department, summary: "Presiune în mulțime.", actions: ["Deschideți culoarul"], source: "ai" },
    teamId: null,
    history: [
      { at: "2026-12-12T10:00:00Z", status: "raportat", actor: "Test" },
      { at: "2026-12-12T10:00:05Z", status: "analizat", actor: "AI" },
    ],
    ...rest,
  };
}

const busy = (id: string, teamId: string): Incident => ({ ...incident({ id }), id, status: "in_lucru", teamId });

describe("reguli de severitate", () => {
  it("scăzută și medie NU pornesc dispecerat automat (rămân la aprobarea managerului)", () => {
    assert.equal(needsAutoDispatch(incident({ severity: "scazuta" })), false);
    assert.equal(needsAutoDispatch(incident({ severity: "medie" })), false);
    assert.equal(planDispatch(incident({ severity: "medie" }), []), null);
  });
  it("ridicată și critică pornesc dispecerat automat", () => {
    assert.equal(needsAutoDispatch(incident({ severity: "ridicata" })), true);
    assert.equal(needsAutoDispatch(incident({ severity: "critica" })), true);
  });
});

describe("selecția echipelor", () => {
  it("echipa notificată pentru o sarcină mai puțin gravă poate fi luată la un caz critic", () => {
    const faint = incident({ department: "medical", type: "Persoană inconștientă", description: "Un om e inconștient." });
    const held = ["med-1", "med-2", "med-3"].map((teamId, index) => {
      const base = incident({ id: `M${index}`, severity: "scazuta", department: "medical" });
      return { ...base, status: "aprobat" as const, teamId };
    });
    const pings = held.map((item) => ({ incident_id: item.id, kind: "ping", team_id: item.teamId, payload: { role: "assigned" } }));
    const plan = planDispatch(faint, [faint, ...held], [], pings)!;
    assert.equal(plan.primary?.departmentId, "medical");
    assert.equal(plan.primary?.leaves.length, 1);
  });
  it("critic de aglomerație → securitate + medical, cele mai apropiate", () => {
    const plan = planDispatch(incident(), [])!;
    assert.equal(plan.primary?.departmentId, "securitate");
    assert.equal(plan.primary?.teamId, "sec-1"); // postul ei e chiar la Intrarea Principală
    assert.deepEqual(plan.support.map((pick) => pick.departmentId), ["medical"]);
  });
  it("bătaie ridicată fără rănit → doar securitate", () => {
    const fight = incident({ severity: "ridicata", type: "Conflict", description: "Doi bărbați se ceartă și se îmbrâncesc." });
    fight.triage!.summary = "Conflict verbal care escaladează.";
    assert.deepEqual(requiredDepartments(fight).support, []);
  });
  it("bătaie cu rănit → securitate + medical", () => {
    const fight = incident({ severity: "ridicata", type: "Bătaie", description: "Bătaie, un om e rănit la cap." });
    assert.deepEqual(requiredDepartments(fight).support, ["medical"]);
  });
  it("urgență medicală critică → medical + securitate pentru culoar", () => {
    const med = incident({ department: "medical", type: "Persoană leșinată", zoneId: "main-stage", description: "Un om a leșinat în față la scenă." });
    const plan = planDispatch(med, [])!;
    assert.equal(plan.primary?.departmentId, "medical");
    assert.equal(plan.primary?.teamId, "med-2"); // Medical Front-of-Stage, la Scena Principală
    assert.deepEqual(plan.support.map((pick) => pick.departmentId), ["securitate"]);
  });
  it("echipele ocupate sunt excluse", () => {
    const plan = planDispatch(incident(), [busy("X1", "sec-1")])!;
    assert.notEqual(plan.primary?.teamId, "sec-1");
  });
  it("echipele care au refuzat sunt excluse", () => {
    const plan = planDispatch(incident(), [], ["sec-1"])!;
    assert.notEqual(plan.primary?.teamId, "sec-1");
  });
  it("fără echipă eligibilă → primary null + departamentul lipsă raportat (nu eșuează în tăcere)", () => {
    const all = ["sec-1", "sec-2", "sec-3"].map((team, index) => busy(`B${index}`, team));
    const plan = planDispatch(incident(), all)!;
    assert.equal(plan.primary, null);
    assert.ok(plan.missing.includes("securitate"));
  });
});

describe("echipe ocupate cu lucruri mai puțin grave", () => {
  const held = (id: string, teamId: string, severity: Severity, status: "aprobat" | "in_lucru" = "aprobat"): Incident => ({
    ...incident({ id, severity }),
    status,
    teamId,
  });
  const fight = incident({
    department: "medical",
    type: "Leșin la intrare",
    description: "doua persoane s au batut si unul a cazut pe jos si pare sa fie inconsient",
  });
  // Starea reală din baza comună, 12 decembrie: nicio echipă medicală sau de securitate liberă.
  const everyoneBusy = [
    held("M1", "med-1", "scazuta"),
    held("M2a", "med-2", "medie"),
    held("M2b", "med-2", "critica", "in_lucru"),
    held("M3", "med-3", "critica"),
    held("S1", "sec-1", "medie"),
    held("S2", "sec-2", "ridicata"),
    held("S3", "sec-3", "ridicata"),
  ];
  it("bătaie cu persoană inconștientă, toți ocupați → medical + securitate, de la cele mai mici", () => {
    const plan = planDispatch(fight, everyoneBusy)!;
    assert.equal(plan.primary?.teamId, "med-1");
    assert.deepEqual(plan.support.map((pick) => pick.teamId), ["sec-1"]);
    assert.deepEqual(plan.missing, []);
    assert.equal(plan.primary?.leaves.length, 1);
  });
  it("echipa liberă are prioritate față de una ocupată", () => {
    const plan = planDispatch(fight, everyoneBusy.filter((item) => item.teamId !== "med-3"))!;
    assert.equal(plan.primary?.teamId, "med-3");
    assert.deepEqual(plan.primary?.leaves, []);
  });
  it("cine a refuzat nu e luat de la altă sarcină", () => {
    assert.equal(planDispatch(fight, everyoneBusy, ["med-1"])!.primary, null);
  });
  it("un incident ridicat nu întrerupe o intervenție începută", () => {
    const high = incident({ severity: "ridicata" });
    const started = ["sec-1", "sec-2", "sec-3"].map((team) => held(`Z${team}`, team, "medie", "in_lucru"));
    assert.equal(planDispatch(high, started)!.primary, null);
  });
  it("bătaie scrisă „s-au batut”, analizată ca medicală ridicată → cere și securitate", () => {
    const high = { ...fight, triage: { ...fight.triage!, severity: "ridicata" as const } };
    assert.deepEqual(requiredDepartments(high).support, ["securitate"]);
  });
});

describe("sfaturi până ajunge ajutorul", () => {
  it("recunoaște „inconștient” și scris greșit", () => {
    for (const text of ["inconsient", "incosntient", "inconștient"]) {
      assert.equal(adviceFor(`s-au batut, unul pare ${text}`).title, "Persoană care nu răspunde");
    }
  });
});

describe("ciclul de viață", () => {
  const dispatched = { ...incident(), status: "aprobat" as const, teamId: "sec-1" };
  const ping = { incident_id: "INC-T1", kind: "ping", team_id: "sec-1", payload: {} };
  const accept = { incident_id: "INC-T1", kind: "response", team_id: "sec-1", payload: { answer: "POT" } };
  const arrived = { incident_id: "INC-T1", kind: "response", team_id: "sec-1", payload: { answer: "SOSIT" } };
  it("trece prin pașii ceruți", () => {
    assert.equal(dispatchStage(incident({ status: "raportat" }), []), "INCIDENT_RECEIVED");
    assert.equal(dispatchStage(incident(), []), "AI_ANALYSIS");
    assert.equal(dispatchStage(dispatched, []), "AUTO_DISPATCH_INITIATED");
    assert.equal(dispatchStage(dispatched, [ping]), "CREW_NOTIFIED");
    assert.equal(dispatchStage(dispatched, [ping, accept]), "CREW_ACCEPTED");
    assert.equal(dispatchStage({ ...dispatched, status: "in_lucru" }, [ping, accept]), "CREW_EN_ROUTE");
    assert.equal(dispatchStage({ ...dispatched, status: "in_lucru" }, [ping, accept, arrived]), "INTERVENTION_IN_PROGRESS");
    assert.equal(dispatchStage({ ...dispatched, status: "rezolvat" }, []), "RESOLVED");
  });
});

describe("accesul la apel", () => {
  const active = { ...incident(), status: "in_lucru" as const, teamId: "sec-1" };
  const events = [{ incident_id: "INC-T1", kind: "ping", team_id: "med-1", payload: {} }];
  it("directorul și managerul intră în orice apel activ, fără invitație", () => {
    assert.equal(canJoinCall("director", null, active, []), true);
    assert.equal(canJoinCall("manager", null, active, []), true);
  });
  it("echipele trimise intră; celelalte nu", () => {
    assert.deepEqual(dispatchedTeamIds(events, active).sort(), ["med-1", "sec-1"]);
    assert.equal(canJoinCall("team_lead", "sec-1", active, events), true);
    assert.equal(canJoinCall("staff", "med-1", active, events), true);
    assert.equal(canJoinCall("staff", "teh-1", active, events), false);
  });
  it("după rezolvare apelul se închide pentru toți", () => {
    assert.equal(canJoinCall("director", null, { ...active, status: "rezolvat" }, events), false);
    assert.equal(roomState({ ...active, status: "rezolvat" }, events, 3), "ENDED");
  });
  it("starea camerei", () => {
    assert.equal(roomState(active, [{ incident_id: "INC-T1", kind: "manager_decision", team_id: null, payload: { decision: "CALL_ROOM_CREATED" } }], 0), "CREATED");
    assert.equal(roomState(active, events, 1), "WAITING_FOR_PARTICIPANTS");
    assert.equal(roomState(active, events, 2), "ACTIVE");
  });
});

describe("reparații după review", () => {
  it("echipa trimisă ca sprijin la alt incident deschis nu mai e liberă", () => {
    const other = { ...incident({ id: "A" }), id: "A", status: "aprobat" as const, teamId: "sec-2" };
    const events = [{ incident_id: "A", kind: "ping", team_id: "med-2", payload: { role: "reinforcement" } }];
    assert.deepEqual(committedElsewhere(incident(), [other], events), ["med-2"]);
    const med = incident({ department: "medical", type: "Persoană leșinată", zoneId: "main-stage", description: "A leșinat." });
    const plan = planDispatch(med, [other], [], events)!;
    assert.notEqual(plan.primary?.teamId, "med-2");
  });
  it("sprijinul care a refuzat la alt incident redevine liber", () => {
    const other = { ...incident({ id: "A" }), id: "A", status: "aprobat" as const, teamId: "sec-2" };
    const events = [
      { incident_id: "A", kind: "ping", team_id: "med-2", payload: {} },
      { incident_id: "A", kind: "response", team_id: "med-2", payload: { answer: "NU_POT" } },
    ];
    assert.deepEqual(committedElsewhere(incident(), [other], events), []);
  });
  it("echipele rezervate de un dispecerat abia pornit nu sunt alese din nou", () => {
    const plan = planDispatch(incident(), [], [], [], ["sec-1"])!;
    assert.notEqual(plan.primary?.teamId, "sec-1");
  });
  it("incident ridicat: sprijinul nu golește un punct medical (zonă critică)", () => {
    const camping = incident({ severity: "ridicata", zoneId: "camping", type: "Bătaie", description: "Bătaie în camping, un om e rănit." });
    const plan = planDispatch(camping, [])!;
    const ids = [plan.primary?.teamId, ...plan.support.map((pick) => pick.teamId)];
    assert.ok(!ids.includes("med-1") && !ids.includes("med-3"), `ales: ${ids.join(", ")}`);
    assert.ok(!ids.includes("sec-1"));
  });
  it("„Am ajuns” (SOSIT) nu anulează cererea de întăriri / escaladarea la director", () => {
    const active = { ...incident(), status: "in_lucru" as const, teamId: "sec-1" };
    const busyOthers = [busy("X2", "sec-2"), busy("X3", "sec-3")];
    const events = [
      { incident_id: "INC-T1", kind: "response", team_id: "sec-1", payload: { answer: "INTARIRI" } },
      { incident_id: "INC-T1", kind: "response", team_id: "sec-1", payload: { answer: "SOSIT" } },
    ];
    assert.equal(escalationOf(active, [active, ...busyOthers], events, Date.now())?.reason, "fara_echipe");
  });
});
