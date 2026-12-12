import type { Department, Incident, Team, Zone } from "./types";

/**
 * Scenariu demo: Beach, Please! — DATE FICTIVE.
 *
 * Amplasamentul, zonele, echipele, persoanele și incidentele sunt inventate, doar inspirate
 * de un festival mare pe litoral. Nu provin din datele, hărțile sau sistemele reale ale
 * festivalului Beach, Please! și nu le reprezintă.
 *
 * Partea de sus a hărții (y mic) este țărmul: Scena Principală e pe plajă, cu marea în spate.
 * ID-urile zonelor, echipelor și incidentelor sunt păstrate din versiunea anterioară, pentru că
 * sunt salvate și în baza de date (`zone_id`, `team_id`, istoric) și în `supabase/seed.sql`.
 */
export const FESTIVAL = { name: "Beach, Please!", day: "Ziua 2 din 4 · date demo", capacity: 55000 };

export const MAP_SIZE = { width: 100, depth: 66 };

export const DEPARTMENTS: Department[] = [
  { id: "securitate", name: "Securitate" },
  { id: "medical", name: "Medical" },
  { id: "tehnic", name: "Tehnic" },
  { id: "logistica", name: "Logistică" },
  { id: "curatenie", name: "Curățenie" },
];

export const ZONES: Zone[] = [
  // Plaja și scenele
  { id: "main-stage", name: "Scena Principală", kind: "scena", x: 50, y: 11, width: 26, depth: 10, height: 12 },
  { id: "sunset-stage", name: "Scena Sunset", kind: "scena", x: 14, y: 25, width: 14, depth: 10, height: 8 },
  { id: "tech-stage", name: "Scena Arena", kind: "scena", x: 86, y: 25, width: 14, depth: 10, height: 8 },
  { id: "backstage", name: "Backstage & Artiști", kind: "zona", x: 78, y: 9, width: 14, depth: 7, height: 3 },
  { id: "medical-plaja", name: "Medical Plajă", kind: "zona", x: 26, y: 10, width: 10, depth: 6, height: 3 },
  { id: "beach-bar", name: "Beach Bar", kind: "zona", x: 68, y: 22, width: 12, depth: 6, height: 3 },
  // Promenada și serviciile
  { id: "food-court", name: "Food Court Promenadă", kind: "zona", x: 66, y: 41, width: 18, depth: 9, height: 3 },
  { id: "medical", name: "Punct Medical Central", kind: "zona", x: 36, y: 41, width: 13, depth: 7, height: 3 },
  { id: "pc-securitate", name: "PC Securitate", kind: "zona", x: 37, y: 55, width: 10, depth: 5, height: 3 },
  { id: "toalete-est", name: "Toalete Est", kind: "zona", x: 80, y: 57, width: 10, depth: 5, height: 3 },
  { id: "camping", name: "Camping Dune", kind: "zona", x: 12, y: 46, width: 16, depth: 12, height: 2 },
  // Intrări
  { id: "poarta-a", name: "Intrarea Principală", kind: "intrare", x: 50, y: 58, width: 12, depth: 5, height: 4 },
  { id: "poarta-b", name: "Intrarea Est", kind: "intrare", x: 93, y: 46, width: 10, depth: 5, height: 4 },
  { id: "poarta-c", name: "Intrarea Camping", kind: "intrare", x: 24, y: 59, width: 10, depth: 5, height: 4 },
];

export const TEAMS: Team[] = [
  { id: "sec-1", name: "Securitate Intrări", departmentId: "securitate", zoneId: "poarta-a" },
  { id: "sec-2", name: "Securitate Front-of-Stage", departmentId: "securitate", zoneId: "main-stage" },
  { id: "sec-3", name: "Patrulă Plajă", departmentId: "securitate", zoneId: "sunset-stage" },
  { id: "med-1", name: "Medical Central", departmentId: "medical", zoneId: "medical" },
  { id: "med-2", name: "Medical Front-of-Stage", departmentId: "medical", zoneId: "main-stage" },
  { id: "med-3", name: "Salvamar Plajă", departmentId: "medical", zoneId: "medical-plaja" },
  { id: "teh-1", name: "Tehnic Energie & Sunet", departmentId: "tehnic", zoneId: "backstage" },
  { id: "teh-2", name: "Tehnic Scene", departmentId: "tehnic", zoneId: "tech-stage" },
  { id: "log-1", name: "Logistică Acces", departmentId: "logistica", zoneId: "poarta-b" },
  { id: "log-2", name: "Logistică Aprovizionare", departmentId: "logistica", zoneId: "food-court" },
  { id: "cur-1", name: "Curățenie Camping", departmentId: "curatenie", zoneId: "camping" },
  { id: "cur-2", name: "Curățenie Plajă", departmentId: "curatenie", zoneId: "sunset-stage" },
];

/** Numele echipei pentru istoricul demo, ca actorii să rămână sincronizați cu `TEAMS`. */
function teamActor(id: string) {
  return TEAMS.find((team) => team.id === id)?.name ?? id;
}

export const DEMO_INCIDENTS: Incident[] = [
  {
    id: "INC-104",
    description: "Aglomerație mare la Intrarea Principală, coada ajunge până în parcare și lumea împinge.",
    zoneId: "poarta-a",
    photoUrl: null,
    reportedBy: "Personal acces",
    status: "analizat",
    teamId: null,
    triage: {
      type: "Aglomerație",
      severity: "critica",
      departmentId: "securitate",
      summary: "Flux blocat la intrarea principală, cu risc de îmbulzeală.",
      actions: [
        "Deschideți culoarele de rezervă de la Intrarea Principală",
        "Redirecționați publicul nou spre Intrarea Camping",
        "Trimiteți o echipă la capătul cozii",
      ],
      source: "demo",
    },
    history: [
      { at: "2026-07-10T18:42:00Z", status: "raportat", actor: "Personal acces" },
      { at: "2026-07-10T18:42:08Z", status: "analizat", actor: "AI" },
    ],
  },
  {
    id: "INC-103",
    description: "Persoană leșinată lângă gardul din fața Scenei Principale, probabil din cauza căldurii.",
    zoneId: "main-stage",
    photoUrl: null,
    reportedBy: "Personal scenă",
    status: "in_lucru",
    teamId: "med-2",
    triage: {
      type: "Urgență medicală",
      severity: "critica",
      departmentId: "medical",
      summary: "Persoană inconștientă în zona din față a scenei de pe plajă.",
      actions: [
        "Trimiteți echipa medicală cea mai apropiată",
        "Eliberați culoarul din stânga scenei",
        "Pregătiți apă și umbră la Punctul Medical Central",
      ],
      source: "demo",
    },
    history: [
      { at: "2026-07-10T18:35:00Z", status: "raportat", actor: "Personal scenă" },
      { at: "2026-07-10T18:35:07Z", status: "analizat", actor: "AI" },
      { at: "2026-07-10T18:35:40Z", status: "aprobat", actor: "Manager" },
      { at: "2026-07-10T18:36:15Z", status: "in_lucru", actor: teamActor("med-2") },
    ],
  },
  {
    id: "INC-102",
    description: "A căzut curentul la patru standuri din Food Court Promenadă.",
    zoneId: "food-court",
    photoUrl: null,
    reportedBy: "Personal food court",
    status: "aprobat",
    teamId: "teh-1",
    triage: {
      type: "Pană de curent",
      severity: "ridicata",
      departmentId: "tehnic",
      summary: "Patru standuri fără curent, posibil un singur circuit.",
      actions: ["Verificați tabloul electric din zonă", "Opriți consumatorii mari înainte de repornire"],
      source: "demo",
    },
    history: [
      { at: "2026-07-10T18:28:00Z", status: "raportat", actor: "Personal food court" },
      { at: "2026-07-10T18:28:09Z", status: "analizat", actor: "AI" },
      { at: "2026-07-10T18:29:30Z", status: "aprobat", actor: "Manager" },
    ],
  },
  {
    id: "INC-101",
    description: "Nisip ud și apă vărsată pe pasarela de lemn de lângă Scena Sunset, se alunecă.",
    zoneId: "sunset-stage",
    photoUrl: null,
    reportedBy: "Voluntar",
    status: "rezolvat",
    teamId: "cur-2",
    triage: {
      type: "Pericol de alunecare",
      severity: "medie",
      departmentId: "curatenie",
      summary: "Suprafață udă pe o zonă de trecere de pe plajă.",
      actions: ["Semnalizați zona", "Curățați și uscați pasarela"],
      source: "demo",
    },
    history: [
      { at: "2026-07-10T18:05:00Z", status: "raportat", actor: "Voluntar" },
      { at: "2026-07-10T18:05:06Z", status: "analizat", actor: "AI" },
      { at: "2026-07-10T18:06:00Z", status: "aprobat", actor: "Manager" },
      { at: "2026-07-10T18:09:00Z", status: "in_lucru", actor: teamActor("cur-2") },
      { at: "2026-07-10T18:17:00Z", status: "rezolvat", actor: teamActor("cur-2") },
    ],
  },
];
