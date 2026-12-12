# Field App: contractul cu restul aplicației

Aplicația de teren e în `app/field/` (branch `field-app`). Rulează în același proiect Next.js ca centrul de comandă,
pe aceleași tipuri (`lib/types.ts`), aceleași date demo (`lib/mock-data.ts`) și același store (`lib/incident-store.tsx`).

## Ce există acum și ce nu

| Parte | Stare |
|---|---|
| Backend / bază de date | **Nu există încă.** Store-ul ține datele în memoria browserului (React context). |
| Supabase | Nu e configurat în repo (nicio dependență, nicio variabilă de mediu). |
| Autentificare | **Mod demo**: angajatul își scrie numele și alege echipa. Nu e securizat. |
| AI triage | Pe branch-ul `ai-incidents` (Vlad). Field App-ul nu face analiză AI: trimite incidentul cu `status: "raportat"` și `triage: null`. |
| Harta 3D | Pe branch-ul `map-3d` (Dragoș). Field App-ul folosește `FestivalMap` prin `FestivalMapProps`. |

Important pentru demo: fiindcă store-ul e în memorie, **telefonul și laptopul nu își văd datele unul altuia**.
Fiecare tab de browser are copia lui. Pentru „raportez pe telefon → apare pe dashboard” e nevoie de `backend/data-sync`.

## Ce am schimbat în fișiere comune

1. `lib/incident-store.tsx`: am adăugat funcția `report(input: NewReport)` și tipul `NewReport`. Nimic existent nu s-a schimbat.
   - Creează un incident nou cu `status: "raportat"`, `triage: null`, `teamId: null` și o intrare în `history`.
   - **Idempotentă după `id`**: dacă un incident cu același id există deja, nu se adaugă a doua oară.
2. `components/app-header.tsx`: headerul de desktop nu se mai afișează pe `/field/*` (aplicația de teren are header și navigație proprii).
3. `app/manifest.ts`, `public/sw.js`, `public/icons/icon.svg`: PWA (manifest, service worker, iconiță).

Nu am modificat `lib/types.ts`, `lib/mock-data.ts` sau `components/ui/`.

## Fluxul unui raport

1. Angajatul completează: categorie (opțională), zonă (`zoneId`), descriere, poză (opțională).
2. Categoria intră deocamdată în descriere, ca prefix: `"Medical: Persoană leșinată..."` (nu există câmp separat în `Incident`).
3. Id-ul e generat pe telefon: `INC-T` + 6 caractere (de ex. `INC-T3FA91C`). Așa reîncercările nu creează duplicate.
4. **Online**: se apelează imediat `report()` din store.
5. **Offline**: raportul se salvează în IndexedDB (`festival-os-field` → `pending-reports`), inclusiv poza (JPEG micșorat, max 1280px, ca data URL).
   Interfața spune clar „Salvat pe telefon”, nu „Trimis”.
6. Când revine conexiunea (evenimentul `online` sau butonul „Reîncearcă”), coada se trimite în ordinea raportării și fiecare raport trimis e șters din IndexedDB.
7. Dacă trimiterea eșuează, raportul rămâne în coadă cu `attempts` și `lastError`, iar indicatorul arată „Eroare sincronizare”.

Indicatorul de sincronizare (din header): `Online`, `Offline`, `Se sincronizează`, `În așteptare`, `Eroare sincronizare`.
Din Profil se poate porni **„Simulează offline”**, pentru demo fără să oprești Wi-Fi-ul.

## Ce face echipa în teren

- Vede sarcinile echipei: incidentele cu `teamId` = echipa ei și `status` `aprobat` sau `in_lucru`.
- Folosește `setTeamStatus` existent: `aprobat → in_lucru → rezolvat`.
- Nu poate aproba și nu poate schimba severitatea. Asta rămâne la manager, în centrul de comandă.

## Când vine backend-ul (propunere, de confirmat cu cine face `backend/data-sync`)

- `report()` devine un insert în tabela de incidente, cu `id` ca cheie primară. Un insert cu `on conflict (id) do nothing` păstrează idempotența.
- Poza merge într-un bucket de storage, iar `photoUrl` devine URL-ul din storage în loc de data URL.
- Sarcinile și statusurile vin prin realtime, filtrate pe `team_id`.
- Login-ul demo e înlocuit cu cod de acces validat pe server, care întoarce utilizatorul, echipa și rolul.
- Câmp propus pentru `Incident`: `category?: string` (acum e prefix în descriere).

Singurul loc din Field App care trebuie schimbat pentru backend e funcția `deliver` din `lib/field/sync.tsx`.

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
lib/field/offline-queue.ts      coada IndexedDB
lib/field/sync.tsx              conectivitate, trimitere, sincronizare
```
