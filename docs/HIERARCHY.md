# Ierarhia

Regulile sunt în `lib/hierarchy.ts`. Sunt un model general de festival, nu organigrama oficială Beach, Please!.

| Nivel | Ce alege la intrare | Ce poate face |
|---|---|---|
| Director operațional | nimic, lucrează din `/command-center` | vede tot, aprobă orice, cere sprijin din alte departamente |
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

## Limite

- Rolul se alege fără parolă. E o simulare: regulile sunt în interfață, nu în baza de date.
- În `incidents.history` baza scrie „Manager”. Numele real vine din `incident_events` (`manager_decision`).
