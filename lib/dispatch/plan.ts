import { buildStaff, leavesCriticalZoneUnderstaffed, zoneStaffing } from "@/lib/ai/staff-matching";
import { readAnalysis } from "@/lib/ai/triage";
import type { StaffCandidate } from "@/lib/ai/types";
import { departmentName, zoneName } from "@/lib/labels";
import type { DepartmentId, Incident, Severity } from "@/lib/types";

// Dispecerat automat pentru incidentele cu severitate RIDICATĂ sau CRITICĂ.
// Planul e DETERMINIST și refolosește StaffMatchingService (lib/ai/staff-matching.ts):
// aceleași echipe, aceeași disponibilitate, aceleași distanțe pe care le vede și AI-ul.
// AI-ul recomandă; aplicația validează aici și execută (vezi use-auto-dispatch.ts).

export const AUTO_DISPATCH_SEVERITIES: readonly Severity[] = ["critica", "ridicata"];

// Scara hărții de simulare. Aceeași valoare implicită ca pe server (FESTIVAL_METERS_PER_MAP_UNIT).
const METERS_PER_MAP_UNIT = 10;

export interface DispatchPick {
  teamId: string;
  name: string;
  departmentId: DepartmentId;
  distanceMeters: number;
  reasons: string[];
  // Sarcinile mai puțin grave pe care echipa le lasă deocamdată ca să vină aici.
  leaves: string[];
}

export interface DispatchPlan {
  severity: Severity;
  primary: DispatchPick | null;
  support: DispatchPick[];
  // Departamente cerute pentru care nu există nicio echipă disponibilă.
  missing: DepartmentId[];
  notes: string[];
}

export function needsAutoDispatch(incident: Incident) {
  return Boolean(incident.triage && AUTO_DISPATCH_SEVERITIES.includes(incident.triage.severity));
}

const INJURY = /r[ăa]nit|s[âa]nger|le[șs]in|inco[a-zșțăâî]{1,5}ient|c[ăa]zut|nu respir|convuls|accident|lovit|ambulan|medic|deshidrat|insola/i;
const CROWD = /aglomer|[îi]mbulze|presiune|[îi]mping|strivi|panic|gard|barier|bu[lș]uc/i;
const CONFLICT = /b[ăa]t[ăa]i|b[ăa]tut|conflict|agresi|atac|scandal|lovit|cu[țt]it|arm[ăa]/i;

// Ce departamente răspund. Nu trimitem toate echipele la orice incident: doar ce cere tipul incidentului.
export function requiredDepartments(incident: Incident): { primary: DepartmentId; support: DepartmentId[] } {
  const triage = incident.triage!;
  const text = `${triage.type} ${triage.summary} ${incident.description}`;
  const primary = triage.departmentId;
  const support = new Set<DepartmentId>();
  const critical = triage.severity === "critica";

  if (primary === "securitate") {
    // Bătaie sau mulțime periculoasă: medicii vin când există (sau se bănuiește) un rănit, ori la presiune critică.
    if (INJURY.test(text) || (critical && CROWD.test(text))) support.add("medical");
  }
  if (primary === "medical") {
    // Urgență medicală în mulțime: securitatea face culoar pentru echipajul medical.
    if (CROWD.test(text) || CONFLICT.test(text) || critical) support.add("securitate");
  }
  if (primary === "tehnic" || primary === "logistica") {
    if (critical && CROWD.test(text)) support.add("securitate");
    if (INJURY.test(text)) support.add("medical");
  }
  support.delete(primary);
  return { primary, support: [...support] };
}

const RANK: Record<Severity, number> = { critica: 0, ridicata: 1, medie: 2, scazuta: 3 };

// Nicio echipă liberă: o luăm pe cea ținută de cele mai puțin grave sarcini, dacă toate sunt sub incidentul nou.
// O intervenție deja începută se întrerupe doar pentru un incident critic.
function pickBusy(
  candidates: StaffCandidate[],
  department: DepartmentId,
  incident: Incident,
  severity: Severity,
  incidents: Incident[],
  exclude: Set<string>,
): DispatchPick | null {
  const options = candidates
    .filter((member) => member.department_id === department && member.status !== "ACTIV" && !exclude.has(member.id))
    .map((member) => {
      const tasks = incidents.filter(
        (other) => other.id !== incident.id && other.teamId === member.id && (other.status === "aprobat" || other.status === "in_lucru"),
      );
      return {
        member,
        tasks,
        started: tasks.some((task) => task.status === "in_lucru"),
        worst: Math.min(...tasks.map((task) => (task.triage ? RANK[task.triage.severity] : 0))),
      };
    })
    .filter(({ tasks, started, worst }) => tasks.length > 0 && worst > RANK[severity] && (!started || severity === "critica"))
    .sort((a, b) => b.worst - a.worst || Number(a.started) - Number(b.started) || a.member.distance_meters - b.member.distance_meters);
  const best = options[0];
  if (!best) return null;
  const leaves = best.tasks.map((task) => `${task.triage?.type ?? "Incident"} (${zoneName(task.zoneId)})`);
  return {
    teamId: best.member.id,
    name: best.member.name,
    departmentId: department,
    distanceMeters: best.member.distance_meters,
    reasons: [
      "Nicio echipă liberă în departament: a fost luată de la ceva mai puțin grav",
      `Lasă deocamdată: ${leaves.join(", ")}`,
      `~${best.member.distance_meters} m de la postul ei`,
    ],
    leaves,
  };
}

function pickBest(
  candidates: StaffCandidate[],
  department: DepartmentId,
  staffing: ReturnType<typeof zoneStaffing>,
  severity: Severity,
  exclude: Set<string>,
  aiChoice: string | null,
  incidentZoneId: string,
): DispatchPick | null {
  const pool = candidates.filter((member) => member.department_id === department && member.status === "ACTIV" && !exclude.has(member.id));
  if (pool.length === 0) return null;

  // Protecția zonelor critice: nu luăm ultima echipă dintr-o poartă / punct medical,
  // decât dacă incidentul e CRITIC și nu există altă variantă.
  // O echipă care rămâne în propria zonă (incidentul e chiar acolo) nu lasă zona neacoperită.
  const safe = pool.filter((member) => member.current_zone === incidentZoneId || !leavesCriticalZoneUnderstaffed(member, staffing));
  const usable = safe.length > 0 ? safe : severity === "critica" ? pool : [];
  if (usable.length === 0) return null;

  const ai = aiChoice ? usable.find((member) => member.id === aiChoice) : undefined;
  const chosen = ai ?? usable[0]; // `buildStaff` e deja sortat după distanță
  const reasons = [
    ai ? "Recomandată de AI și validată de aplicație" : "Cea mai apropiată echipă disponibilă din departament",
    chosen.distance_meters === 0 ? "Postul ei e chiar în zona incidentului" : `~${chosen.distance_meters} m de la postul ei`,
    "Status ACTIV: nu are altă sarcină aprobată sau în lucru",
  ];
  if (!safe.includes(chosen)) reasons.push("Atenție: lasă o zonă critică fără personal (acceptat doar pentru incident critic)");
  return { teamId: chosen.id, name: chosen.name, departmentId: department, distanceMeters: chosen.distance_meters, reasons, leaves: [] };
}

interface PlanEvent {
  incident_id: string;
  kind: string;
  team_id: string | null;
  payload: Record<string, unknown>;
}

// Echipe angajate ca SPRIJIN la alt incident deschis: notificate sau care au preluat sprijinul
// (și nu au refuzat). `buildStaff` vede doar echipa principală (`teamId`), deci sprijinul l-am adăuga dublu.
export function committedElsewhere(incident: Incident, incidents: Incident[], events: PlanEvent[]) {
  const open = new Map(
    incidents
      .filter((other) => other.id !== incident.id && (other.status === "aprobat" || other.status === "in_lucru"))
      .map((other) => [other.id, other.teamId]),
  );
  const committed = new Set<string>();
  const declined = new Set<string>();
  for (const event of events) {
    if (!open.has(event.incident_id) || !event.team_id) continue;
    // Echipa principală primește și ea o notificare, dar nu e sprijin: `pickBusy` hotărăște dacă poate fi luată de acolo.
    if (open.get(event.incident_id) === event.team_id) continue;
    const key = `${event.incident_id}:${event.team_id}`;
    if (event.kind === "ping" || event.kind === "claim") committed.add(key);
    if (event.kind === "response") {
      const answer = event.payload.answer;
      if (answer === "NU_POT" || answer === "OCUPAT") declined.add(key);
      else if (answer === "POT") declined.delete(key);
    }
  }
  return [...new Set([...committed].filter((key) => !declined.has(key)).map((key) => key.split(":")[1]))];
}

export function planDispatch(
  incident: Incident,
  incidents: Incident[],
  declinedIds: string[] = [],
  events: PlanEvent[] = [],
  reserved: string[] = [],
): DispatchPlan | null {
  if (!incident.triage || !needsAutoDispatch(incident)) return null;
  const severity = incident.triage.severity;
  const unavailable = [...new Set([...declinedIds, ...committedElsewhere(incident, incidents, events), ...reserved])];
  const staff = buildStaff(incident.zoneId, incident.id, incidents, unavailable, { metersPerMapUnit: METERS_PER_MAP_UNIT });
  const analysis = readAnalysis(incident.triage);
  const { primary: primaryDepartment, support: supportDepartments } = requiredDepartments(incident);

  // Luată de la altă sarcină: doar echipe care nu au refuzat, nu sunt rezervate și nu sunt deja sprijin în altă parte.
  const notBorrowable = new Set([...declinedIds, ...reserved, ...committedElsewhere(incident, incidents, events)]);
  const available = staff.filter((member) => !notBorrowable.has(member.id));
  const taken = new Set<string>();
  const missing: DepartmentId[] = [];
  // Zonele critice se recalculează după fiecare alegere: o echipă plecată nu mai acoperă poarta.
  const remaining = () => staff.map((member) => (taken.has(member.id) ? { ...member, status: "NU POT" as const } : member));

  const primary =
    pickBest(staff, primaryDepartment, zoneStaffing(remaining()), severity, taken, analysis?.primary_staff?.id ?? null, incident.zoneId) ??
    pickBusy(available, primaryDepartment, incident, severity, incidents, taken);
  if (primary) taken.add(primary.teamId);
  else missing.push(primaryDepartment);

  const support: DispatchPick[] = [];
  for (const department of supportDepartments) {
    const aiSupport = analysis?.ping_staff_ids.find((id) => staff.find((member) => member.id === id)?.department_id === department) ?? null;
    const pick =
      pickBest(staff, department, zoneStaffing(remaining()), severity, taken, aiSupport, incident.zoneId) ??
      pickBusy(available, department, incident, severity, incidents, taken);
    if (pick) {
      taken.add(pick.teamId);
      support.push({ ...pick, reasons: [`Sprijin ${departmentName(department).toLowerCase()} cerut de tipul incidentului`, ...pick.reasons] });
    } else {
      missing.push(department);
    }
  }

  const notes = [
    "Locația echipelor = postul lor din planul festivalului (nu există GPS în sistem).",
    "Bateria, semnalul și finalul de tură nu sunt raportate de telefoane încă: nu au influențat alegerea.",
  ];
  return { severity, primary, support, missing, notes };
}

// ---------- Ciclul de viață al dispeceratului, derivat din date reale ----------

export type DispatchStage =
  | "INCIDENT_RECEIVED"
  | "AI_ANALYSIS"
  | "AUTO_DISPATCH_INITIATED"
  | "CREW_NOTIFIED"
  | "CREW_ACCEPTED"
  | "CREW_EN_ROUTE"
  | "CREW_ARRIVED"
  | "INTERVENTION_IN_PROGRESS"
  | "RESOLVED";

export const STAGE_LABEL: Record<DispatchStage, string> = {
  INCIDENT_RECEIVED: "Incident primit",
  AI_ANALYSIS: "Analiză AI",
  AUTO_DISPATCH_INITIATED: "Dispecerat automat pornit",
  CREW_NOTIFIED: "Echipă notificată",
  CREW_ACCEPTED: "Echipa a confirmat",
  CREW_EN_ROUTE: "Echipa e pe drum",
  CREW_ARRIVED: "Echipa a ajuns",
  INTERVENTION_IN_PROGRESS: "Intervenție în curs",
  RESOLVED: "Rezolvat",
};

interface StageEvent {
  incident_id: string;
  kind: string;
  team_id: string | null;
  payload: Record<string, unknown>;
}

export function dispatchStage(incident: Incident, events: StageEvent[]): DispatchStage {
  if (incident.status === "rezolvat") return "RESOLVED";
  if (incident.status === "raportat") return "INCIDENT_RECEIVED";
  if (incident.status === "analizat") return "AI_ANALYSIS";
  const own = events.filter((event) => event.incident_id === incident.id);
  const assigned = (event: StageEvent) => event.team_id === incident.teamId;
  if (own.some((event) => event.kind === "response" && event.payload.answer === "SOSIT" && assigned(event))) {
    return incident.status === "in_lucru" ? "INTERVENTION_IN_PROGRESS" : "CREW_ARRIVED";
  }
  if (incident.status === "in_lucru") return "CREW_EN_ROUTE";
  if (own.some((event) => event.kind === "response" && event.payload.answer === "POT" && assigned(event))) return "CREW_ACCEPTED";
  if (own.some((event) => event.kind === "ping")) return "CREW_NOTIFIED";
  return "AUTO_DISPATCH_INITIATED";
}

export function autoDispatchEvent<T extends StageEvent>(events: T[], incidentId: string) {
  return events.find((event) => event.incident_id === incidentId && event.kind === "manager_decision" && event.payload.decision === "AUTO_DISPATCH");
}

export function dispatchedTeamIds(events: StageEvent[], incident: Incident) {
  const ids = new Set<string>();
  if (incident.teamId) ids.add(incident.teamId);
  for (const event of events) {
    if (event.incident_id !== incident.id || !event.team_id) continue;
    if (event.kind === "ping" || event.kind === "claim") ids.add(event.team_id);
  }
  return [...ids];
}
