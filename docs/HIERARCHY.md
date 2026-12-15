# Ierarhia

Regulile sunt în `lib/hierarchy.ts`. Sunt un model general de festival, nu organigrama unui festival real.

| Nivel | Ce alege la intrare | Ce poate face |
|---|---|---|
| Director operațional | nimic, lucrează din `/command-center` | vede tot, aprobă orice, cere sprijin din alte departamente, gestionează orice incident |
| Manager de departament | departamentul | vede departamentul lui, aprobă, modifică, respinge, trimite echipele lui |
| Șef de echipă | departamentul și echipa | acceptă, refuză, începe, cere întăriri, închide |
| Personal de teren | echipa | raportează, vede sarcinile echipei |

Rapoartele neanalizate nu au încă departament, deci le văd toți managerii.

La Medical funcțiile sunt: coordonator medical, lider clinic, paramedic sau prim-ajutorist.

## Când urcă la director

- Incident critic: imediat. Managerul și directorul îl văd amândoi, decide primul.
- Managerul nu a decis în 2 minute de la analiză (`MANAGER_DEADLINE_MS`).
- Echipa a refuzat sau cere întăriri și departamentul nu mai are echipe libere. Directorul cere sprijin unei echipe din alt departament, iar șeful ei preia din „Disponibile”.

Managerul poate decide și după ce incidentul a urcat.

## Gestionarea incidentelor de către director

Din Centrul de comandă sau din „Incidente”, butonul „Gestionează incidentul”: schimbă starea, echipa, tipul, severitatea, departamentul, zona și descrierea, redeschide sau șterge. „Gestionează toate incidentele” închide sau șterge tot ce se vede în listă.

- Cere codul directorului, o dată pe dispozitiv. Codul e verificat în baza de date (`20261215170000_director_control.sql`), nu doar în interfață. În migrare scrie cum se setează.
- Echipa înlocuită e retrasă (`RECALL` în jurnal), iar cea nouă e sunată.
- Dacă incidentul s-a schimbat între timp, modificarea e refuzată, nu suprascrisă.

## Limite

- În afară de codul directorului, rolul se alege fără parolă. E o simulare: regulile celorlalte roluri sunt în interfață, nu în baza de date.
- În `incidents.history` baza scrie „Manager”. Numele real vine din `incident_events` (`manager_decision`).
