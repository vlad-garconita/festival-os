import type { Department, Incident, Team, Zone } from "./types";

export const FESTIVAL = { name: "NOVA Fest 2027", day: "Ziua 2 din 3", capacity: 40000 };

export const MAP_SIZE = { width: 100, depth: 66 };

export const DEPARTMENTS: Department[] = [
  { id: "securitate", name: "Securitate" },
  { id: "medical", name: "Medical" },
  { id: "tehnic", name: "Tehnic" },
  { id: "logistica", name: "Logistică" },
  { id: "curatenie", name: "Curățenie" },
];

export const ZONES: Zone[] = [
  { id: "main-stage", name: "Main Stage", kind: "scena", x: 50, y: 11, width: 26, depth: 10, height: 12 },
  { id: "tech-stage", name: "Tech Stage", kind: "scena", x: 86, y: 25, width: 14, depth: 10, height: 8 },
  { id: "sunset-stage", name: "Sunset Stage", kind: "scena", x: 14, y: 25, width: 14, depth: 10, height: 8 },
  { id: "backstage", name: "Backstage", kind: "zona", x: 78, y: 9, width: 14, depth: 7, height: 3 },
  { id: "food-court", name: "Food Court", kind: "zona", x: 66, y: 41, width: 18, depth: 9, height: 3 },
  { id: "medical", name: "Punct medical", kind: "zona", x: 36, y: 41, width: 13, depth: 7, height: 3 },
  { id: "camping", name: "Camping", kind: "zona", x: 12, y: 46, width: 16, depth: 12, height: 2 },
  { id: "poarta-a", name: "Poarta A", kind: "intrare", x: 50, y: 58, width: 12, depth: 5, height: 4 },
  { id: "poarta-b", name: "Poarta B", kind: "intrare", x: 93, y: 46, width: 10, depth: 5, height: 4 },
  { id: "poarta-c", name: "Poarta C", kind: "intrare", x: 24, y: 59, width: 10, depth: 5, height: 4 },
];

export const TEAMS: Team[] = [
  { id: "sec-1", name: "Securitate 1", departmentId: "securitate", zoneId: "poarta-a" },
  { id: "sec-2", name: "Securitate 2", departmentId: "securitate", zoneId: "main-stage" },
  { id: "med-1", name: "Medical 1", departmentId: "medical", zoneId: "medical" },
  { id: "med-2", name: "Medical 2", departmentId: "medical", zoneId: "main-stage" },
  { id: "teh-1", name: "Tehnic 1", departmentId: "tehnic", zoneId: "backstage" },
  { id: "teh-2", name: "Tehnic 2", departmentId: "tehnic", zoneId: "tech-stage" },
  { id: "log-1", name: "Logistică 1", departmentId: "logistica", zoneId: "poarta-b" },
  { id: "log-2", name: "Logistică 2", departmentId: "logistica", zoneId: "food-court" },
  { id: "cur-1", name: "Curățenie 1", departmentId: "curatenie", zoneId: "camping" },
  { id: "cur-2", name: "Curățenie 2", departmentId: "curatenie", zoneId: "sunset-stage" },
];

export const DEMO_INCIDENTS: Incident[] = [
  {
    id: "INC-104",
    description: "Aglomerație mare la Poarta A, coada ajunge până la drum și lumea împinge.",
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
        "Deschideți culoarele de rezervă de la Poarta A",
        "Redirecționați publicul nou spre Poarta C",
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
    description: "Persoană leșinată lângă gardul din față, la Main Stage.",
    zoneId: "main-stage",
    photoUrl: null,
    reportedBy: "Personal scenă",
    status: "in_lucru",
    teamId: "med-2",
    triage: {
      type: "Urgență medicală",
      severity: "critica",
      departmentId: "medical",
      summary: "Persoană inconștientă în zona din față a scenei.",
      actions: ["Trimiteți echipa medicală cea mai apropiată", "Eliberați culoarul din stânga scenei"],
      source: "demo",
    },
    history: [
      { at: "2026-07-10T18:35:00Z", status: "raportat", actor: "Personal scenă" },
      { at: "2026-07-10T18:35:07Z", status: "analizat", actor: "AI" },
      { at: "2026-07-10T18:35:40Z", status: "aprobat", actor: "Manager" },
      { at: "2026-07-10T18:36:15Z", status: "in_lucru", actor: "Medical 2" },
    ],
  },
  {
    id: "INC-102",
    description: "A căzut curentul la patru standuri din Food Court.",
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
    description: "Apă vărsată pe pasarela de lângă Sunset Stage, se alunecă.",
    zoneId: "sunset-stage",
    photoUrl: null,
    reportedBy: "Voluntar",
    status: "rezolvat",
    teamId: "cur-2",
    triage: {
      type: "Pericol de alunecare",
      severity: "medie",
      departmentId: "curatenie",
      summary: "Suprafață udă pe o zonă de trecere.",
      actions: ["Semnalizați zona", "Uscați pasarela"],
      source: "demo",
    },
    history: [
      { at: "2026-07-10T18:05:00Z", status: "raportat", actor: "Voluntar" },
      { at: "2026-07-10T18:05:06Z", status: "analizat", actor: "AI" },
      { at: "2026-07-10T18:06:00Z", status: "aprobat", actor: "Manager" },
      { at: "2026-07-10T18:09:00Z", status: "in_lucru", actor: "Curățenie 2" },
      { at: "2026-07-10T18:17:00Z", status: "rezolvat", actor: "Curățenie 2" },
    ],
  },
];
