# Field App: contractul cu restul aplicației

Aplicația de teren e în `app/field/` (branch `field-app`). Rulează în același proiect Next.js ca centrul de comandă,
pe aceleași tipuri (`lib/types.ts`), aceleași date demo (`lib/mock-data.ts`) și același store (`lib/incident-store.tsx`).

## Legătura cu backend-ul

Aplicația de teren e conectată la Supabase prin `lib/incident-store.tsx`. Un raport trimis de pe telefon apare în centrul de comandă, iar sarcinile aprobate apar pe telefon.

| Parte | Stare |
|---|---|
| Autentificare | **Mod demo**: angajatul își scrie numele și alege echipa. Nu e securizat. |
| AI triage | Pe branch-ul `ai-incidents`. Raportul pleacă cu `status: "raportat"` și fără analiză. |
| Harta | `FestivalMap` prin `FestivalMapProps`. Harta 3D intră fără alte schimbări. |

## Fluxul unui raport

1. Angajatul completează: categorie (opțională), zonă, descriere, poză (opțională).
2. Categoria intră ca prefix în descriere: `"Medical: Persoană leșinată..."`.
3. `submitReport` din `lib/field/sync.tsx` apelează `reportIncident`, cu poza ca fișier.
4. Raportul intră întâi în coada de pe telefon (`lib/outbox.ts`, poza în `lib/photos.ts`), apoi pleacă.
5. Fără internet rămâne pe telefon și pleacă singur la revenire. Același id nu se salvează de două ori.

E o singură coadă offline pentru toată aplicația.

**„Simulează offline"** (din Profil) oprește trimiterea, primirea și schimbarea statusului, fără să oprești Wi-Fi-ul. Se dezactivează la reîncărcarea paginii.

## Ce face echipa în teren

- Vede sarcinile echipei: incidentele cu `teamId` = echipa ei și `status` `aprobat` sau `in_lucru`.
- Folosește `setTeamStatus` existent: `aprobat → in_lucru → rezolvat`.
- Nu poate aproba și nu poate schimba severitatea. Asta rămâne la manager, în centrul de comandă.

## Rute

| Rută | Ce e |
|---|---|
| `/field` | Acasă: salut, echipă, buton mare „Raportează incident”, sarcini active, rapoartele mele |
| `/field/tasks` | Sarcinile echipei, cu butoane de status |
| `/field/report` | Formularul de raportare |
| `/field/reports` | Istoricul rapoartelor mele, inclusiv cele salvate pe telefon |
| `/field/map` | Harta festivalului (`FestivalMap`) |
| `/field/profile` | Profil, conexiune, „Simulează offline”, ieșire din tură |

## Fișiere

```
app/field/layout.tsx            providers + shell
app/field/_components/          header, navigație jos, login demo, card de sarcină, indicator sync
app/field/team-tasks.tsx        lista de sarcini
app/field/{tasks,report,reports,map,profile}/
lib/field/session.tsx           sesiunea demo (localStorage)
lib/field/sync.tsx              leagă formularul de reportIncident și de coada comună
```
