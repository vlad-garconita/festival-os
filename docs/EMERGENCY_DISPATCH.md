# Dispecerat automat, alerte de urgență și apel de incident

Trei extensii peste fluxul existent (AI Incident Manager, ierarhia pe 4 roluri, jurnalul `incident_events`).
**Nicio migrare nouă**: totul folosește tabelele `incidents` și `incident_events` existente.

## 1. Dispecerat automat (RIDICAT și CRITIC)

| Severitate | Ce se întâmplă |
|---|---|
| Scăzută, Medie | Neschimbat: AI analizează, managerul aprobă / modifică / respinge. |
| **Ridicată** | AI analizează → aplicația alege imediat echipa potrivită cea mai apropiată → **trimisă fără aprobare**. Managerul primește alertă și poate interveni. |
| **Critică** | La fel, plus sprijin din alt departament când tipul incidentului o cere (ex. mulțime periculoasă → securitate + medical). Alertă pentru manager și director. |

### Cum ocolește aprobarea
- `lib/dispatch/use-auto-dispatch.ts` urmărește incidentele `analizat` cu severitate ridicată/critică.
- Execută aceeași trecere ca managerul (`analizat → aprobat` cu `team_id`), deci trigger-ul bazei de date
  și Centrul de comandă funcționează neschimbat. În `incidents.history` baza scrie „Manager”; numele real
  („Sistem · dispecerat automat”) vine din jurnal (`withDecisionNames`).
- Rulează pe telefonul care a raportat (imediat), pe telefoanele managerilor (după 3 s), pe celelalte (8 s)
  și în Centrul de comandă (5 s). Primul reușește; ceilalți văd incidentul deja `aprobat`.

- Nu pleacă automat incidentele analizate acum mai mult de 10 minute și nici cele modificate sau respinse de manager.

### Idempotență și concurență
- Lacătul e actualizarea condiționată `update … where status = 'analizat'`. Doar dispozitivul care a schimbat
  efectiv rândul scrie dispeceratul; dacă managerul a aprobat între timp, nu se scrie nimic automat.
- Un singur dispecerat odată pe dispozitiv; echipele tocmai trimise sunt rezervate 60 s. Echipele trimise ca
  sprijin la alt incident deschis (notificate sau care au preluat) nu sunt considerate libere.
- Dacă dispozitivul cade după aprobare, dar înainte de notificări, alt dispozitiv le reia după 20 s.
- Evenimentele au id-uri deterministe, deci o a doua rulare nu dublează nimic (cheia primară respinge duplicatul):
  `auto-<incident>`, `dispatch-<incident>-<echipă>`, `call-<incident>`, `autofail-<incident>`, `nocrew-<incident>`.

### Selecția echipelor (`lib/dispatch/plan.ts`)
Refolosește `StaffMatchingService` (`lib/ai/staff-matching.ts`), aceeași sursă ca AI-ul:
1. departamentul potrivit tipului (+ departamentele de sprijin cerute, nu toate echipele);
2. întâi echipe **ACTIV** (fără sarcină aprobată/în lucru, fără refuz `NU_POT`/`OCUPAT`);
3. distanța reală pe planul zonelor; recomandarea AI e folosită dacă e eligibilă;
4. dacă nu e nimeni liber, o echipă ținută de ceva mai puțin grav: își lasă deocamdată sarcina și i se spune care (o intervenție deja
   începută se întrerupe doar pentru un incident critic). Echipele aflate la incidente la fel de grave nu se mută;
5. protecția zonelor critice (porți, puncte medicale): nu luăm ultima echipă, decât la incident critic.

Date care **nu există încă** și nu sunt inventate: GPS-ul personalului (locația = postul echipei), bateria,
semnalul, finalul de tură. Planul spune asta explicit în `notes`.

### Pagina incidentului (`/field/incident/[id]`)
Alertele și notificările duc direct la incidentul lor, pentru orice rol: locul pe hartă, ce s-a raportat, cine vine, butoanele echipei.
Managerul poate trimite de aici o echipă din departamentul lui, și la incidentul altui departament.
La incidentele critice apar pași „până ajunge ajutorul” (`lib/emergency-advice.ts`): texte fixe, nu scrise de AI, după
recomandările Resuscitation Council UK (2025), NHS și St John Ambulance.

### Fără echipă eligibilă
Nu eșuează în tăcere: `AUTO_DISPATCH_FAILED` + mesaj urgent `NO_CREW` pentru manageri și director.
Sprijinul găsit în alt departament pleacă totuși. Hook-ul reîncearcă la 15 s (o echipă se poate elibera). Escaladarea existentă rămâne: incidentul critic e la director,
care poate cere sprijin din alt departament. Căutarea nu are rază limitată: e deja cea mai apropiată echipă eligibilă din tot festivalul.

### Ciclul de viață (derivat, fără coloane noi)
| Pas | Sursă |
|---|---|
| INCIDENT_RECEIVED | `status = raportat` |
| AI_ANALYSIS | `status = analizat` |
| AUTO_DISPATCH_INITIATED | `status = aprobat` + eveniment `AUTO_DISPATCH` |
| CREW_NOTIFIED | eveniment `ping` |
| CREW_ACCEPTED | `response` cu `POT` de la echipa atribuită |
| CREW_EN_ROUTE | `status = in_lucru` („Începe intervenția”) |
| CREW_ARRIVED / INTERVENTION_IN_PROGRESS | `response` cu `SOSIT` („Am ajuns la incident”) |
| RESOLVED | `status = rezolvat` |

Funcția: `dispatchStage(incident, events)`.

### Audit (`incident_events`, `kind = manager_decision`, `payload.decision = AUTO_DISPATCH`)
`severity`, `team_id`, `reasons[]`, `support[{team_id, reasons}]`, `missing[]`, `notes[]`,
`ai_recommendation`, `followed_ai`, `dispatched_at`. Intervențiile managerului (val nou, override)
se scriu ca înainte.

### Ce poate face managerul după dispecerat
Ecranul `/field/manager` → secțiunea **Dispecerat automat**: echipa aleasă și motivele, sprijinul, livrarea alertelor,
pasul curent, **Intră în apel**, **Trimite întăriri** (valul existent). Schimbarea echipei principale după aprobare
nu e permisă de trigger-ul bazei de date: se trimit întăriri în locul ei.

## 2. Alerte de urgență pe telefon

`lib/field/alerts.ts` + `app/field/_components/emergency-alert.tsx`.

| Nivel | Sunet (sintetizat local, fără fișiere protejate) | Vibrație | Repetare |
|---|---|---|---|
| Critic | 2 tonuri alternante rapide + ton final, undă pătrată, câștig maxim | 7 impulsuri lungi | 8 cicluri sau până la confirmare |
| Ridicat | 3 bipuri + ton înalt, câștig 0,78 | 4 impulsuri | 5 cicluri |
| Mediu | 2 tonuri, câștig 0,55 | 2 impulsuri | 2 cicluri |
| Scăzut | 2 tonuri scurte, câștig 0,4 | 1 impuls | o dată |

Sunetul e generat ca WAV în memorie și redat printr-un singur element `<audio>`, deblocat la prima atingere a ecranului.
După deblocare, alarma pornește singură când vine o alertă din rețea, fără să mai apeși „Test”. Dacă vine înainte de
prima atingere, sună la prima atingere. Alertele neconfirmate sună din nou când revii în aplicație.
Incidentele critice din zona echipei tale te alertează și dacă nu ești tu cel trimis.
Alerta pe tot ecranul arată: severitate, tip, locație, reper, descriere, distanță, echipă, acțiunea de făcut, ora.
Acțiuni: **Accept / Confirm**, **Nu pot**, **Întăriri**, **Deschide incidentul**, **Intră în apel**.
Confirmarea oprește sunetul. Nu rezolvă incidentul: notificarea rămâne în centrul de notificări.
Ridicat și critic vibrează chiar dacă vibrația e oprită din preferințe.
Test și activare: **Profil → Alerte de urgență**.

### Limite reale (iOS / Android)
- Volumul hardware nu poate fi ridicat din browser. Modul silențios, „Nu deranja” și restricțiile sistemului au prioritate.
- Primul sunet cere o atingere a ecranului (regula de autoplay). După aceea, alertele sună singure.
- **iPhone**: vibrația din web nu există. Sunetul merge doar cu aplicația deschisă. Pe iOS 16.4+ încercăm sesiunea
  audio „playback”, ca să se audă și cu butonul de silențios. Notificările în fundal merg doar cu aplicația adăugată
  pe ecranul principal, după ce utilizatorul le permite.
- **Android (Chrome)**: vibrația merge. Notificările în fundal (`showNotification` cu tipar de vibrație și `requireInteraction`)
  merg cu service worker-ul, adică doar în build-ul de producție.
- Push când aplicația e complet închisă cere Web Push (chei VAPID + server). **Nu e implementat.**
- Testele pe dispozitive fizice **nu au fost făcute** încă. De făcut pe un Android și pe un iPhone reale.

## 3. Apel vocal de incident

`lib/call/use-incident-call.ts`, `components/call/call-screen.tsx`, rutele `/field/call/[id]` și `/command-center/call/[id]`.

- **Audio real prin WebRTC**, peer-to-peer (mesh). E potrivit pentru 2–6 participanți, cât au echipele unui incident.
- **Semnalizarea** (SDP + ICE) și **lista de participanți** trec prin Supabase Realtime: `broadcast` și `presence` pe canalul `call:<incidentId>`.
  Supabase nu transportă audio.
- Camera se creează automat la un dispecerat cu ≥2 echipe (`CALL_ROOM_CREATED`). Pentru o singură echipă, primul care intră o deschide.
  Stări: `CREATED`, `WAITING_FOR_PARTICIPANTS`, `ACTIVE`, `ENDED` (incident rezolvat).
- Comenzi: Mut / Pornește microfonul, Ieși, Reintră. Pe ecran: participanții, starea conexiunii, cine vorbește, durata.
- Reconectare: la reconectarea canalului prezența se re-anunță. La `failed` sau la schimbarea rețelei se face ICE restart.
- Apelurile **nu se înregistrează**.

### Managerul și directorul intră în ORICE apel activ
- Directorul: Centrul de comandă → detaliile incidentului → **Intră în apelul activ** (`/command-center/call/<id>`).
- Managerul: `/field/manager` → **Intră în apel**, sau din alertă.
- Nu au nevoie de invitație și nu trebuie să fi fost acolo de la început. Intră ca participant nou: nimeni nu e deconectat,
  apelul nu se repornește, iar toți văd anunțul „<rol> (<nume>) a intrat în apel”.

### Cerințe și credențiale
- **HTTPS** pentru microfon pe telefon: Vercel, sau local `npm run dev -- -H 0.0.0.0 --experimental-https`.
- **Permisiunea pentru microfon** se cere o dată. După un refuz, browserul nu mai arată fereastra și o pagină web nu o poate redeschide: ecranul explică unde se
  deblochează (`lib/call/microphone.ts`) și oferă „Intră fără microfon, doar asculți”.
- **TURN** pentru rețele mobile / NAT strict. Opțional, din variabile de server, citite de `GET /api/call/ice`:
  `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL`. Fără TURN, apelul merge sigur în aceeași rețea Wi-Fi. Între rețele mobile diferite poate eșua.
- Pentru grupuri mari sau fiabilitate de producție: un SFU gestionat (LiveKit, Daily etc.) în spatele aceluiași hook.

## Securitate: ce e și ce nu e

- Rolurile se aleg fără parolă (limita existentă a ierarhiei demo). Regulile de acces la apel (`lib/call/access.ts`)
  și dispeceratul sunt verificate **în aplicație, nu pe server**. Canalele Realtime sunt publice pentru cheia anon.
- Pentru producție: Supabase Auth, roluri în baza de date, canale Realtime **private** cu politici RLS pe `realtime.messages`,
  iar dispeceratul automat mutat într-o funcție de server (Edge Function / trigger) cu cheia de serviciu.
- AI-ul nu decide singur: aplicația validează (echipe ACTIV, departament, zone critice) înainte de orice scriere.
  Mesajul critic amintește de 112. Aplicația nu înlocuiește serviciile de urgență.

## Contract pentru Centrul de comandă

Totul vine prin `useIncidents()` + `useOpsEvents()` (realtime existent):

| Ce | De unde |
|---|---|
| Dispecerat automat pornit | eveniment `manager_decision`, `payload.decision = "AUTO_DISPATCH"` → `autoDispatchEvent(events, id)` |
| Echipele trimise | `dispatchedTeamIds(events, incident)` |
| Pasul curent | `dispatchStage(incident, events)` + `STAGE_LABEL` |
| Confirmări echipe | `ack` (alertă livrată), `response` (`POT`, `NU_POT`, `OCUPAT`, `INTARIRI`, `SOSIT`) |
| Fără echipă | `AUTO_DISPATCH_FAILED` + `message` cu `payload.kind = "NO_CREW"` |
| Camera de apel | `CALL_ROOM_CREATED` → `callRoomExists(events, id)` |
| Buton „Intră în apel” | componenta gata făcută `<IncidentCallPanel incident={…} />` (`components/call/incident-call-panel.tsx`) |

În `app/command-center/` am adăugat doar `useAutoDispatch({ graceMs: 5000 })` și `<IncidentCallPanel />` în detaliile incidentului.

## Teste

`npm test`: 19 teste pentru regulile de severitate, selecția echipelor (ocupate/refuzate excluse, sprijin pe tip,
fără echipă eligibilă, sprijin deja angajat, rezervări, protecția zonelor critice), sosirea care nu anulează întăririle, ciclul de viață, accesul la apel și stările camerei.
