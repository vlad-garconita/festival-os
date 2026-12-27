# FESTIVAL OS

Platformă inteligentă de management operațional pentru festivaluri și evenimente mari.
Construită la **HACKSTAGE 2026** (București, 12–13 decembrie) · provocarea **04 · Live & Festivals**.

## Ce face

FESTIVAL OS conectează organizatorii, managerii și personalul din teren într-un singur sistem.

- **Incidente cu AI**: angajații raportează o problemă, AI-ul o analizează, alege departamentul și propune acțiuni.
- **Coordonare echipe**: managerul aprobă (la cele ridicate și critice, echipa pleacă automat), echipa primește sarcina, progresul se vede în timp real.
- **Hartă live**: scene, echipe și incidente pe o hartă interactivă a festivalului.
- **Centru de comandă**: managerii văd situația operațională în timp real.
- **Offline-first**: personalul raportează fără internet; datele se sincronizează când revine conexiunea.

### Exemplu

1. Un angajat raportează *aglomerație la intrarea principală*.
2. AI-ul clasifică incidentul (severitate, tip), recomandă departamentul responsabil (Securitate) și propune acțiuni.
3. Managerul departamentului aprobă. Dacă e critic sau nu răspunde în 2 minute, decide directorul ([ierarhia](docs/HIERARCHY.md)).
4. Echipa de securitate primește sarcina pe telefon și marchează progresul.
5. Incidentul se închide pe hartă.

## Pornire

```
npm install
npm run dev
```

Pentru datele comune, copiază `.env.example` în `.env.local` și completează valorile primite de la Vlad Garconita. Fără ele, aplicația pornește cu date locale. `.env.local` nu se pune pe GitHub.

Apoi deschide http://localhost:3000. Centrul de comandă e la `/command-center`, aplicația de teren la `/field`.

## Structura și branch-urile

O singură aplicație, pe aceleași tipuri, aceleași date și același design.

| Folder | Ce conține | Branch | Responsabil |
|--------|------------|--------|-------------|
| `app/command-center/` | dashboard | `command-center` | David |
| `app/incidents/`, `lib/ai/` | AI Incident Manager, AI triage | `ai-incidents` | Vlad U. |
| `app/field/` | aplicația de teren | `field-app` | Edi |
| `app/audit/` | istoric | `audit` | TBD |
| `components/map-3d/` | harta 3D | `map-3d` | Ștefan |
| `lib/incident-store.tsx`, `supabase/` | baza de date și sincronizarea | `backend/data-sync` | Vlad Garconita |
| `app/privacy/`, `content/legal/` | politica de confidențialitate, pagină publică (EN / RO) | `website` | TBD |
| `docs/` | scenariu demo | `docs/product-demo` | TBD |
| `docs/` | pitch | `docs/pitch` | Dragoș |

Fișiere comune, se schimbă doar după ce anunțați echipa:

- `lib/types.ts`: tipurile de date
- `lib/mock-data.ts`: datele simulate
- `components/ui/`: butoane, câmpuri, culori

Reguli:

- Harta 3D păstrează proprietățile `FestivalMapProps`. Versiunea 2D rămâne ca rezervă.
- Auriul se folosește doar pentru ce așteaptă decizia managerului.
- AI-ul recomandă, managerul aprobă. Excepție: la severitate ridicată sau critică, aplicația trimite imediat cea mai apropiată echipă eligibilă, iar managerul e anunțat ([detalii](docs/EMERGENCY_DISPATCH.md)). Datele sunt simulate.

## Cum folosești datele

Orice componentă client ia datele din `useIncidents()` (`lib/incident-store.tsx`). Ecranele se actualizează singure când se schimbă ceva.

| Funcție | Cine o folosește | Ce face |
|---------|------------------|---------|
| `reportIncident(report, poza)` | aplicația de teren | trimite un raport nou; id-ul vine din `newIncidentId()`, poza e opțională |
| `saveTriage(id, triage)` | AI | salvează analiza și cere aprobarea managerului |
| `approve(id, teamId)` | centrul de comandă | aprobă și trimite echipa |
| `setTeamStatus(id, status)` | aplicația de teren | `in_lucru`, apoi `rezolvat` |

`saveTriage`, `approve` și `setTeamStatus` întorc `true` dacă s-a salvat. Altfel, mesajul e în `error`.

`reportIncident` întoarce `trimis`, `in_asteptare` (fără internet, raportul e salvat pe telefon și pleacă singur) sau `respins` (date invalide). Coada (`lib/outbox.ts`) e în `pendingReports`. Un raport retrimis cu același id nu se dublează.

Pentru poză, dă direct fișierul din `<input type="file" accept="image/*" capture="environment">`. E micșorată pe telefon, fără datele de localizare, și așteaptă în coadă dacă nu e internet. Dacă poza nu poate fi trimisă, raportul pleacă fără ea. Linkul ajunge în `incident.photoUrl`, iar `IncidentPhoto` din `components/ui` o afișează.

Pozele sunt publice pentru cine are linkul. La demo folosiți doar poze făcute de voi, fără persoane reale rănite sau recognoscibile.

Analiza AI trebuie să respecte tipul `Triage`: severitate și departament din listă, între 1 și 10 acțiuni. Altfel baza de date o refuză.

**Testele automate nu rulează pe baza comună.** Porniți-le cu variabilele goale, ca să folosească datele locale (în Git Bash pe Windows sau în terminalul de Linux/Mac):

```
NEXT_PUBLIC_SUPABASE_URL= NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY= npm run dev
```

Baza de date acceptă doar ordinea raportat, analizat, aprobat, în lucru, rezolvat și scrie singură istoricul. Datele demo se resetează cu `supabase/seed.sql`.

Demo-ul nu are conturi: oricine are linkul poate raporta și aproba.

## Status

Faza 1 (structură, design, navigație, tipuri, date demo). Incidentele se sincronizează live prin Supabase, iar recomandările AI sunt date demo până la conectarea modulelor.

- [Planul de produs](docs/PRODUCT.md)
- [Plan inițial](docs/PLAN.md)
- [Aplicația de iPhone (Field App)](docs/IPHONE_APP.md)
- [Rezumatul regulamentului](docs/RULES.md)

## Transparență (cerută de Art. 5.2)

Lista se completează pe parcurs: biblioteci, componente open-source, seturi de date, instrumente AI folosite și ce parte a fost generată sau asistată de AI.

| Ce | Pentru ce | Generat/asistat de AI? |
|----|-----------|------------------------|
| Next.js, React, TypeScript, Tailwind CSS, ESLint | aplicația web | Nu (open-source) |
| Supabase (Postgres, Realtime, supabase-js) | baza de date și actualizările live | Nu; schema e generată de AI |
| Three.js, React Three Fiber, drei | harta 3D | Nu (open-source) |
| Schibsted Grotesk, Big Shoulders (licență OFL, în `app/fonts`) | fonturi | Nu (open-source) |
| Groq API (modelele open-weight gpt-oss-120b și gpt-oss-20b) | analiza incidentelor | Nu (serviciu extern); promptul e asistat de AI |
| Claude Code (Claude Opus 5.5) | structura, designul și codul din Faza 1, backend-ul, documentația | Da, generat de AI |
| NOVA Festival (festival demonstrativ fictiv): zone, echipe, incidente | date demo inventate, nu reprezintă niciun festival real | Da, generat de AI |
