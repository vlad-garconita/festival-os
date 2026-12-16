# Field App: contractul cu restul aplicației

Aplicația de teren e în `app/field/` (branch `field-app`). Rulează în același proiect Next.js ca centrul de comandă,
pe aceleași tipuri (`lib/types.ts`), aceleași date (`lib/mock-data.ts`) și **același store** (`lib/incident-store.tsx`),
deci pe același proiect Supabase. Centrul de comandă nu trebuie schimbat ca să vadă ce raportează terenul.

## Ce e existent și ce e nou

| Element | Stare | Detalii |
|---|---|---|
| Tabela `incidents` | **existentă, nemodificată** | Field App-ul doar inserează (`raportat`) și avansează statusul prin regulile din trigger. |
| Bucket `incident-photos` | **existent, nemodificat** | Pozele urcă prin `lib/photos.ts` (store-ul comun). |
| `incidents.triage` | **existent**, folosit cu o cheie în plus | Câmpurile cerute de constrângere rămân identice; analiza AI completă stă în `triage.ai`, override-ul managerului în `triage.override`. Centrul de comandă le poate ignora. |
| Tabela `incident_events` | **NOUĂ** (migrare `supabase/migrations/20261212130000_incident_events.sql`) | Jurnal append-only: notificări, confirmări de livrare, răspunsuri, preluări, mesaje, decizii, rulări AI. **Încă neaplicată în Supabase** — până atunci Field App-ul folosește automat o copie locală. |
| `POST /api/ai/incident` | **NOU** | AI Incident Manager, doar pe server. Vezi `docs/AI_INCIDENT_MANAGER.md`. |
| Autentificare | mod demo, neschimbat | Nume + rol + departament / echipă, vezi `docs/HIERARCHY.md`. Nu e securizat. |

### Modificări în fișiere comune (mici, compatibile)

1. `lib/outbox.ts`, `lib/incident-store.tsx`, `components/app-header.tsx`: neschimbate față de `main`. „Simulează offline” folosește `simulatedOffline` / `setSimulatedOffline` din store-ul comun.
2. `package.json`: `@anthropic-ai/sdk` și `zod` (pentru AI pe server și validarea răspunsului).

Nimic din `lib/types.ts`, `lib/mock-data.ts`, `components/ui/` sau din schema existentă nu s-a schimbat.

## Pentru Vlad (C): de aplicat migrarea

În Supabase → SQL Editor, rulează conținutul `supabase/migrations/20261212130000_incident_events.sql`
(sau `supabase db push`). Verificare: Profil → „Jurnal operațional” trebuie să arate `Supabase`, nu `Local`.
Fără ea: notificările, răspunsurile echipelor și escaladarea merg doar în browserul în care au fost create.

## Fluxul unui raport

1. Angajatul completează: titlu, categorie, descriere, severitate estimată, departament sugerat, zonă, poză (opțional).
2. Formularul cheamă `reportIncident(raport, fisier)` din `useFieldSync()` (`lib/field/sync.tsx`):
   - `raport: IncidentReport` = `{ title, category, description, severity, departmentId, zoneId }`;
   - `fisier`: obiectul `File` real (cameră sau galerie) sau `null`.
3. `reportIncident` validează și apelează **`reportIncident(report, photo)` din store-ul comun** — singurul cod de upload/insert:
   id generat pe telefon (`newIncidentId`), poza micșorată și ținută în IndexedDB până la trimitere,
   coadă offline (`lib/outbox.ts`), insert idempotent (cheie duplicată = deja trimis), reîncercare la 5 s și la revenirea internetului.
4. Titlul, categoria, severitatea și departamentul intră în `description` (max 1000 caractere), fiindcă `incidents` nu are coloane separate.
5. Interfața spune „Raport trimis” **doar** când store-ul confirmă insert-ul în Supabase. Altfel: „Salvat pe telefon” (în coadă)
   sau „Salvat local (demo)” (fără Supabase configurat). Dacă poza nu a putut fi urcată, mesajul store-ului apare pe ecranul final.
6. După ce raportul există în baza de date, telefonul care l-a trimis cere o singură dată analiza AI (`lib/field/auto-triage.ts`)
   și o salvează în `triage` (`raportat → analizat`). Centrul de comandă vede propunerea exact ca până acum.

## Fluxul human-in-the-loop

| Pas | Cine | Unde se scrie |
|---|---|---|
| Raport | teren | `incidents` (insert) |
| Analiză AI (INITIAL_TRIAGE) | server | `incidents.triage` + `incident_events` (`ai_analysis`) |
| Aprobă | manager (centrul de comandă sau `/field/manager`) | `incidents` (`analizat → aprobat`, `team_id`) + `incident_events` (`manager_decision`, `ping`) |
| Modifică / respinge (MANAGER_OVERRIDE) | manager | `incident_events` (`manager_decision`, `ai_analysis`) + `incidents.triage` cât timp e `analizat` |
| Livrare notificare | telefonul echipei | `incident_events` (`ack`) — abia atunci UI-ul spune „livrat” |
| Răspuns POT / NU POT / OCUPAT / ÎNTĂRIRI | echipa | `incident_events` (`response`) |
| Val următor (WAVE_ESCALATION_OR_REROUTE) | manager | `incident_events` (`ai_analysis`, `ping` cu `role: reinforcement`) |
| Preluare sarcină de sprijin | altă echipă | `incident_events` (`claim`) |
| Început / rezolvat | echipa atribuită | `incidents` (`aprobat → in_lucru → rezolvat`) |

Trigger-ul existent nu permite schimbarea `team_id` după aprobare, așa că escaladarea **adaugă echipe de sprijin**, nu mută sarcina.

### Structura `incident_events`

```ts
{ id: string; incident_id: string; kind: "ai_analysis" | "manager_decision" | "ping" | "ack" | "response" | "claim" | "message";
  team_id: string | null; actor: string; payload: object; created_at: string }
```

Payload-uri: `ping { role: "assigned" | "reinforcement", wave, message, alert_intensity, severity }`,
`ack { ping_id }`, `response { answer: "POT" | "NU_POT" | "OCUPAT" | "INTARIRI", note }`,
`manager_decision { decision: "APPROVE" | "MODIFY" | "REJECT" | "MANUAL_TRIAGE", ... }`,
`ai_analysis { ok, mode, analysis | reason, corrections }`, `message { text, urgent }` (centrul de comandă poate trimite mesaje echipelor așa).

## Puncte de integrare pentru centrul de comandă

- **Analiza AI**: `incident.triage.ai` (tip `AIIncidentAnalysis`, `lib/ai/schema.ts`); citire sigură cu `readAnalysis(triage)` din `lib/ai/triage.ts`.
- **Rulare AI din centrul de comandă**: `POST /api/ai/incident` cu `{ mode, incident_id, ... }`, sau hook-ul `useAIActions()` din `lib/field/ai-actions.ts`.
- **Notificări către echipe**: inserați în `incident_events` un `ping` (echipa vede imediat) sau un `message`.
- **Stare livrare**: `ack` cu `payload.ping_id`.
- **Realtime**: `incidents` (existent) și `incident_events` (după migrare) sunt în publicația `supabase_realtime`.

## Stări de sincronizare afișate

`Online`, `Offline`, `Sincronizare` (sunt rapoarte sau răspunsuri în coadă), `Eroare sync` (eroare raportată de store), `Mod demo local` (fără Supabase).
Din Profil se poate porni „Simulează offline”: oprește trimiterea, primirea și schimbarea statusului, apoi coada pleacă singură la dezactivare.

## Fără internet

- **Paginile** (`public/sw.js`): fișierele aplicației se iau de pe telefon; paginile vin din rețea, iar după 3 secunde fără răspuns
  din copie. Profil → „Pregătit pentru offline” arată dacă totul e descărcat.
- **Datele** (`lib/local-copy.ts`): ultimele incidente și jurnalul stau în IndexedDB. Copia e doar pentru afișare, cu „Date de la ora X”.
  Cât timp `fresh` e fals (serverul n-a confirmat încă), dispeceratul automat și analiza AI stau oprite.
- **Răspunsurile** (`lib/field/events.tsx`): se scriu întâi pe telefon, apoi pe server. `add()` întoarce `trimis`, `pe_telefon`,
  `respins` sau `nesalvat`; interfața spune „trimis” doar la primul.
- **Doar cu internet**: „Începe intervenția”, „Finalizează”, aprobările și acțiunile directorului. Fără internet echipa poate trimite
  „Anunță că venim” și „Am ajuns”. La început și la final se verifică și echipa, ca nimeni să nu închidă o sarcină mutată.
- Fără internet nu vin sarcini noi și nici alerte. Pentru urgențe rămân stațiile radio.

## Rute

| Rută | Ce e |
|---|---|
| `/field` | Dashboard: salut, echipă, festival, acțiuni rapide, alerte urgente, sarcini, activitate |
| `/field/tasks` | Sarcini: ale mele (atribuite + preluate), disponibile (cereri de întărire), finalizate |
| `/field/report` | Raportare incident cu cameră / galerie |
| `/field/reports` | Istoricul rapoartelor mele, inclusiv cele încă pe telefon |
| `/field/notifications` | Atribuiri, alerte, actualizări, mesaje |
| `/field/team` | Echipa și echipele departamentului, cu încărcarea lor |
| `/field/manager` | Manager de departament: analize AI, aprobare / modificare / respingere, triaj manual, escaladare |
| `/field/map` | Locul rezervat pentru harta 3D (vezi `docs/FESTIVAL_MAP_INTEGRATION.md`) + lista incidentelor pe zone |
| `/field/profile` | Profil, notificări, conexiune, informații aplicație, ieșire din tură |

## Variabile de mediu

Vezi `.env.example`. Obligatorii pentru date live: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
Pentru AI: `GROQ_API_KEY` (doar server). Opționale: `AI_PROVIDER`, `AI_MODEL`, `AI_EFFORT`, `AI_WAVE_RADII_METERS`,
`FESTIVAL_METERS_PER_MAP_UNIT`, `FESTIVAL_CONTEXT`.

## Testare pe telefon real (DE FĂCUT — nu a fost încă făcută pe un dispozitiv fizic)

1. Laptopul și telefonul pe aceeași rețea Wi-Fi. IP-ul Mac-ului: System Settings → Wi-Fi → Details.
2. Pentru cameră pe HTTP e suficient: `npm run dev -- -H 0.0.0.0`, apoi pe telefon `http://IP-MAC:3000/field`.
   Pentru PWA instalabilă și service worker e nevoie de HTTPS: `npx next dev --experimental-https -H 0.0.0.0`
   (pe telefon accepți certificatul local) sau un deploy pe Vercel.
3. Pe iPhone (Safari) și pe Android (Chrome), bifează:
   - [ ] „Fă o poză” deschide camera din spate (`capture="environment"` e doar un indiciu; pe iOS poate apărea meniul Cameră / Bibliotecă);
   - [ ] după poză revii în formular și vezi previzualizarea;
   - [ ] „Refă” și „Șterge” funcționează; „Din galerie” deschide galeria;
   - [ ] o poză HEIC de pe iPhone se previzualizează și se trimite;
   - [ ] „Trimite raportul” arată „Raport trimis”; raportul apare în centrul de comandă pe laptop, cu poza;
   - [ ] în Supabase → Storage → `incident-photos` există `<id>.jpg`;
   - [ ] cu „Simulează offline” (sau modul avion) apare „Salvat pe telefon”; la revenire raportul ajunge singur;
   - [ ] după câteva secunde raportul trece în „Așteaptă aprobare” (dacă AI-ul e configurat).
4. Notează pe ce telefon / browser a mers și ce nu, în lista de bug-uri.

## Scanarea brățării NFC (`/field/scan`)

- Pot scana doar echipele și managerii de la Medical și Securitate. Medicii văd datele medicale, paza vede biletul și accesul.
- Persoanele sunt fictive (`lib/bracelets.ts`). Nu există încă o legătură cu sistemul de brățări al unui festival.
- Citirea reală merge în Chrome pe Android, prin HTTPS. Un cip necunoscut se leagă de o persoană demonstrativă, doar pe acel telefon.
- În `incident_events` ajunge un mesaj cu codul brățării, motivul și cine a scanat. Numele și datele medicale nu se salvează.
- Limită: rolul se alege la intrare, deci separarea e doar în interfață. Pentru date reale, fișa trebuie cerută de la un server care verifică rolul.
