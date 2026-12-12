# Plan (propunere, de discutat la 09:30)

## Demo-ul pe care îl construim (4 minute)

Construim exact fluxul din exemplu, cap-coadă, pe datele unui festival inventat:

1. **Telefon angajat (PWA)**: raportare incident (text/voce/poză + locația pe hartă). Merge și cu modul avion pornit.
2. **AI**: tip, severitate, departament recomandat, pași propuși.
3. **Centru de comandă (laptop)**: hartă live cu scene, echipe, incidente; managerul apasă „Aprobă”.
4. **Telefon echipă**: primește sarcina, apasă „În lucru” → „Rezolvat”.
5. Wow moment: se oprește internetul pe telefon, se raportează 2 incidente, se pornește internetul și apar instant pe hartă.

## Roluri (6 oameni)

| # | Rol | Ce face |
|---|-----|---------|
| 1 | Lead + pitch | ține scope-ul, timpul, datele demo, slide-urile, scenariul de 4 minute, repetiții |
| 2 | Frontend: centru de comandă | dashboard + hartă (scene, echipe, incidente), flux aprobare |
| 3 | Frontend: aplicația de teren | PWA mobil: raportare, lista de sarcini, status |
| 4 | Backend + realtime | baza de date, API, actualizări live între telefoane și dashboard |
| 5 | AI | prompt + structură JSON pentru analiză incident, rutare la departament, acțiuni propuse |
| 6 | Offline + design | coadă offline (IndexedDB) + sincronizare, identitate vizuală, harta festivalului |

## Stack propus (alegem rapid, nu dezbatem 1 oră)

- Next.js + Tailwind (un singur proiect: `/command` și `/field`)
- Supabase (Postgres + Realtime + Storage) sau Firebase
- Leaflet sau o imagine SVG a festivalului ca hartă
- Un LLM cu output JSON structurat pentru analiză
- PWA: service worker + IndexedDB pentru offline
- Deploy pe Vercel ca să avem link public pentru predare

## Timeline

| Ora | Obiectiv |
|-----|----------|
| 10:00–11:00 | setup repo, deploy gol pe Vercel, schema DB, date festival demo |
| 11:00–15:00 | raportare → DB → dashboard (fără AI, fără offline) |
| 15:00–19:00 | AI în flux + aprobare + sarcini pe telefon |
| 19:00–23:00 | offline + sync, harta arată bine |
| 23:00–03:00 | polish, cazuri demo, pregătit pentru evaluatorii de noapte |
| 03:00–07:00 | buguri, video demo de rezervă, slide-uri |
| 07:00–09:30 | repetiții pitch, freeze cod |
| **09:30** | **predare link-uri (termen 10:00)** |

## Idei de diferențiere (Impact + Originalitate)

- Anunțuri automate pentru public (ex. „Intrarea A e aglomerată, folosește Intrarea C”), ca să arătăm impact și pentru fani, nu doar pentru staff.
- Raport post-festival generat de AI (incidente, timpi de răspuns, zone cu probleme).
- Detectare tipare: 3 raportări în aceeași zonă → AI grupează și escaladează.
