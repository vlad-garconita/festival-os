# Harta 3D a festivalului

Harta e **o singură componentă**, montată în două locuri, cu aceleași date:

| Unde | Fișier | Varianta |
|---|---|---|
| Command Center (laptop), coloana din mijloc | `app/command-center/command-center.tsx` | `desktop` (implicit) |
| Field App (telefon), `/field/map` | `app/field/map/page.tsx` | `mobile` |

Codul e în `components/map-3d/`. Randarea folosește Three.js prin React Three Fiber și drei, încărcate cu
`next/dynamic` (`ssr: false`), deci nu intră în bundle-ul paginilor care nu au hartă.

## Props

```ts
export interface FestivalMapProps {
  incidents: Incident[];                     // lib/types.ts, live din useIncidents()
  selectedId: string | null;
  onSelect: (incidentId: string) => void;
  focusZoneId?: string | null;               // postul echipei: camera pornește acolo, traseele pleacă de acolo
  onSelectZone?: (zoneId: string) => void;
  variant?: "desktop" | "mobile";            // mobile = gesturi touch, mai puține detalii, UI compact
  className?: string;
}
```

Componenta umple părintele (`h-full w-full`); înălțimea o dă pagina.

## De unde vin datele (nimic inventat)

- **Incidente**: prop-ul `incidents`, adică `useIncidents()` din `lib/incident-store.tsx`, abonat deja la
  Supabase Realtime. Harta nu deschide alt canal; un incident nou sau schimbat apare fără refresh.
  Incidentele `rezolvat` nu sunt afișate. Culoarea = `SEVERITY_COLOR[triage.severity]`, fără triage = `--color-low`.
  Severitatea critică are puls animat (oprit la `prefers-reduced-motion`).
- **Locul exact**: `incident.position` (`pos_x`, `pos_y` în bază, unități `MAP_SIZE`), opțional. Îl pune raportorul cu
  pinul din `/field/report` sau îl aduce un cod QR cu linkul `/field/report?x=50&y=58`. Zona se deduce cu `nearestZone()`.
- **Fără pin** știm doar `zone_id`. Marcajul stă în zona lui, răsfirat dacă sunt mai multe, ca punct de
  afișare, nu ca locație reală. Un incident cu `zoneId` care nu există în `ZONES` **nu primește coordonate**: apare
  în lista „incidente fără zonă pe hartă”.
- **Echipe**: `TEAMS` (`lib/mock-data.ts`), desenate la **postul alocat** (`Team.zoneId`) sau, cât sunt trimise, la incidentul lor.
  Cine e trimis, cine a răspuns și cine e ocupat vine din `lib/dispatch/crews.ts`, același calcul pentru hartă, cifre și recomandare. Nu există GPS pentru
  personal; panoul echipei spune explicit asta.
- **Zone**: `ZONES` (`lib/mock-data.ts`) cu aceleași `id`-uri ca `incidents.zone_id`. Fiecare zonă are un model 3D
  după `id` (`scene/structures.tsx`); o zonă nouă primește automat un pavilion generic după `kind`.
- **Densitatea publicului**: aplicația nu are senzori, deci harta nu o arată. Stratul de căldură (`heat`) primește doar date
  calculate din incidente reale (riscul pe zone, în Istoric).
- **Programul artiștilor**: nu există în aplicație, deci harta nu afișează program.

## Geometrie (`layout.ts`)

- Scara: 1 unitate = `METERS_PER_UNIT` (10 m, `lib/geo.ts`), deci harta are 1000 × 660 m. Zoomul merge până la 15 m pe
  lățime (`CLOSEST_METERS`); bara de scară și grila de 10 m / 1 m urmează zoomul, iar marcajele se micșorează cu `markerScale()`.
- GPS: `lib/field/use-gps.ts`. NOVA e un loc fictiv, deci harta se leagă de terenul real: „Locația mea” → pui pinul unde ești →
  „Sunt aici”. Legătura rămâne pe telefon. Pentru toate telefoanele deodată: `NEXT_PUBLIC_FESTIVAL_GPS` (vezi `.env.example`).
  Se presupune că sus pe hartă e nordul; altă direcție se dă ca ultimul număr din variabilă. Coordonatele GPS nu se trimit nicăieri.
- Spațiul hărții: `MAP_SIZE` (100 × 66). În 3D: `x − 50`, `y − 33`; marea e la nord (y mic).
- Rețeaua de alei (`PATH_NODES`, `PATH_EDGES`) e și desenul aleilor, și graful pentru trasee (Dijkstra).
  `ZONE_ACCESS` leagă fiecare zonă de rețea. Când există `focusZoneId`, selectarea unei zone, echipe sau a unui
  incident desenează traseul pe alei de la post până acolo.

## Interacțiuni

- Selecție: click/tap pe incident → `onSelect(id)`; pe zonă → panou + `onSelectZone?.(id)`; pe echipă → panou.
- Căutare: scene, intrări, zone, incidente, echipe; camera zboară la rezultat.
- Camera: ortografică, izometrică. Desktop: drag = deplasare, click dreapta = rotire, rotiță = zoom.
  Telefon: un deget = deplasare, două = zoom și rotire. Butoane: busolă (nord), +/−, ansamblu, 2D/3D, ecran complet.
  Tastatură (focus pe hartă): `+`, `−`, `0`.
- Straturi: incidente, echipe, etichete; strat de căldură doar dacă pagina dă `heat`.

## Culori

Doar variabile CSS din design system (`app/styles/tokens.css`), citite de pe elementul hărții (`theme.ts`):
`--color-night/surface/raised/line/ink/muted`, `--color-accent(-strong)` (cyan: selecție, postul echipei,
traseu), `--color-secondary` (structură, marea, echipele de securitate) și culorile de severitate.
Fără auriu; violetul e rezervat AI-ului, deci harta nu îl folosește. Suprascrierile locale ale paginii
(ex. `.field-app`) se aplică automat. Dacă `--color-accent` lipsește, harta cade pe `--color-gold`.

## Rezerve

- Fără WebGL sau dacă scena 3D eșuează: plan 2D (SVG) cu aceleași zone, alei și incidente (`festival-map-2d.tsx`).
- `pixelRatio` limitat la 2; pe `mobile` fără umbre și cu mai puține obiecte decorative.

## Sute de incidente

- Incidentele apropiate pe ecran devin o bulă cu număr (`groups.ts`). Numărul de bule depinde de mărimea hărții, nu de numărul de incidente. Inelul arată gravitatea; e subțire când sunt doar medii și scăzute.
- Roșu plin = are critice de care nu se ocupă nimeni, iar în colț câte („!2”). Dacă toate echipele trimise refuză, bula redevine roșie.
- Echipa trimisă apare o singură dată, deasupra incidentului: contur punctat = nu a răspuns, disc plin = vine, bifă verde = a ajuns.
  După refuz nu mai are traseu. Traseul roșu duce la un incident critic, celelalte sunt neutre.
- Un incident nou primește un inel alb 15 secunde (`newIds`). Cu cursorul pe o bulă vezi de când așteaptă cel mai vechi.
- Cyanul înseamnă selecție sau decizie. Luminile clădirilor folosesc `decorPalette()`.
- Click pe bulă deschide lista fără să miște harta; mărirea e un buton în listă.
- Filtrul „De decis” e comun cu lista. Un neanalizat rămâne vizibil la orice departament, fiindcă poate fi al oricăruia.
- Când nu e loc, se mută întâi numele zonelor, apoi echipele, niciodată bulele (`scene/label-projector.tsx`). Un nume fără loc se ascunde, o echipă nu.
- Cele fără pin au un singur contor pe zonă. Nu primesc un loc inventat, oricât mărești.
- Un incident neanalizat are semnul lui („?”), nu culoarea „scăzută”: poate fi oricât de grav.
- Filtrul se aplică doar la desenare. Echipele ocupate și traseele se calculează din toate incidentele, iar incidentul ales rămâne vizibil.
- Bulele sunt butoane DOM peste scenă, iar click-ul îl împarte harta după poziție, ca să poată fi trasă și de pe ele.
- Incidentele și jurnalul se încarcă în pagini (`lib/pages.ts`): Supabase întoarce cel mult 1000 de rânduri la o cerere.
- Alt festival: zonele sunt în `lib/mock-data.ts`, aleile și intrările în `layout.ts`. Bulele, filtrele și camera nu depind de ele; clădirile cunoscute sunt în `scene/structures.tsx`, iar o zonă nouă primește una simplă.
