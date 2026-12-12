# Harta 3D a festivalului: contractul de integrare

Harta 3D interactivă **nu este construită** în Field App. Există doar un loc rezervat, cu marginile clare,
ca harta reală să poată fi montată fără să se schimbe restul aplicației.

- Componentă: `FestivalMapSlot` — `app/field/_components/festival-map-slot.tsx`
- Folosită în: `/field/map` (`app/field/map/page.tsx`)
- Marcaj DOM: `data-map-slot="festival-3d"`
- Ce afișează acum: un panou de sticlă cu grilă animată și textul „INTERACTIVE 3D MAP — INTEGRATION PENDING”.
  Nu desenează zone, nu are coordonate inventate și nu arată poziții de personal.

## Cum se integrează harta reală

Înlocuiești corpul `FestivalMapSlot` (sau exporți o componentă cu aceleași props din modulul `map-3d`
și o imporți în locul ei). Pagina `/field/map` și restul aplicației rămân neschimbate.

```ts
export interface FestivalMapSlotProps {
  festivalId: string;              // "nova-fest-2027" în datele de simulare
  zones: MapZoneRef[];             // { id, name, kind: "scena" | "intrare" | "zona" }
  incidents: MapIncidentRef[];     // { id, zoneId, status, severity | null, label, reportedAt }
  selectedIncidentId: string | null;
  focusZoneId: string | null;      // postul echipei care folosește telefonul
  onSelectIncident: (incidentId: string) => void;
  onSelectZone?: (zoneId: string) => void;
  className?: string;
}
```

## Identificatori

- **Zone**: `zoneId` = `incidents.zone_id` = `ZONES[].id` din `lib/mock-data.ts` (`main-stage`, `poarta-a`, `food-court`...).
  Geometria 3D (GeoJSON-ul lui Ștefan) trebuie să folosească aceleași id-uri ca proprietate pe fiecare feature.
- **Incidente**: `incidents.id`. Localizarea e la nivel de zonă; schema nu are încă coordonate exacte.
  Dacă harta are nevoie de un punct, îl alege în interiorul poligonului zonei (ex. centroidul) — nu e o locație reală.
- **Echipe**: `TEAMS[].id` (`sec-1`, `med-2`...), cu postul în `TEAMS[].zoneId`.

## Date în timp real

`incidents` vine din `useIncidents()` (`lib/incident-store.tsx`), care e deja abonat la Supabase Realtime
(tabela `incidents`). Pagina transformă lista în `MapIncidentRef[]` la fiecare schimbare, deci harta primește
props noi automat; nu trebuie să deschidă propriul canal Realtime. Dacă totuși vrea, canalul e
`postgres_changes` pe `public.incidents` (și `public.incident_events` pentru notificări, după migrare).

## Ce NU e disponibil încă (nu se inventează)

- Poziții GPS ale personalului: nu există în schemă și nu sunt autorizate. Când vor exista, se adaugă
  un prop opțional `staffPositions` doar pentru rolurile care au voie să le vadă.
- Coordonate exacte ale incidentelor.
- Scara reală a hărții: AI-ul folosește `FESTIVAL_METERS_PER_MAP_UNIT` peste harta de simulare.

## Evenimente

- `onSelectIncident(id)`: pagina arată detaliile incidentului sub hartă (deja implementat).
- `onSelectZone(id)`: opțional; poate filtra lista de pe pagină.
