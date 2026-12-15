import { roleTitle } from "./hierarchy";
import { TEAMS } from "./mock-data";

// Membrii echipelor. PERSOANE FICTIVE, ca restul scenariului NOVA Festival.
// Pentru un festival real, `membersOf` ar citi evidența personalului din baza de date.

export interface TeamMember {
  name: string;
  title: string;
  lead: boolean;
}

/** Primul din listă conduce echipa. După virgulă: funcția, acolo unde titlul departamentului e prea general. */
const ROSTER: Record<string, readonly string[]> = {
  "sec-1": ["Bogdan Neagu", "Alina Petcu", "Cosmin Rusu", "Denis Moraru", "Larisa Toma"],
  "sec-2": ["Florin Costea", "Iulia Barbu", "Marius Lupu", "Sorin Anghel", "Teodora Nistor"],
  "sec-3": ["Gabriela Manea", "Ovidiu Sava", "Răzvan Oprea"],
  "med-1": ["Simona Dragomir", "Călin Munteanu, Paramedic", "Diana Pavel, Paramedic", "Horia Enache, Prim-ajutorist"],
  "med-2": ["Victor Albu", "Anca Ciobanu, Paramedic", "Emil Roman, Prim-ajutorist"],
  "med-3": ["Oana Grigore", "Lucian Voicu, Paramedic", "Raluca Matei, Prim-ajutorist"],
  "teh-1": ["Adrian Filip", "Bianca Stoica", "Mihnea Dinu"],
  "teh-2": ["Cristina Balan", "George Tănase", "Paul Iordache"],
  "log-1": ["Nicoleta Zamfir", "Ionuț Bratu", "Robert Cozma"],
  "log-2": ["Sebastian Preda", "Carmen Vlad", "Ștefania Ene"],
  "cur-1": ["Monica Sandu", "Alex Crăciun", "Daria Florea", "Petru Ilie"],
  "cur-2": ["Dan Apostu", "Ilinca Radu", "Matei Coman", "Sara Dima"],
};

/** `me`: persoana conectată pe acest telefon. Șeful ia locul șefului din listă, ceilalți se adaugă la final. */
export function membersOf(teamId: string, me?: { name: string; lead: boolean }): TeamMember[] {
  const team = TEAMS.find((item) => item.id === teamId);
  if (!team) return [];
  const members = (ROSTER[teamId] ?? []).map((entry, index) => {
    const [name, title] = entry.split(", ");
    const lead = index === 0;
    return { name, title: title ?? roleTitle(lead ? "team_lead" : "staff", team.departmentId), lead };
  });
  if (!me) return members;
  const own = { ...me, title: roleTitle(me.lead ? "team_lead" : "staff", team.departmentId) };
  return me.lead ? [own, ...members.slice(1)] : [...members, own];
}
