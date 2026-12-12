# FESTIVAL OS

Platformă inteligentă de management operațional pentru festivaluri și evenimente mari.
Construită la **HACKSTAGE 2026** (București, 12–13 decembrie) · provocarea **04 · Live & Festivals**.

## Ce face

FESTIVAL OS conectează organizatorii, managerii și personalul din teren într-un singur sistem.

- **Incidente cu AI**: angajații raportează o problemă, AI-ul o analizează, alege departamentul și propune acțiuni.
- **Coordonare echipe**: managerul aprobă, echipa primește sarcina, progresul se vede în timp real.
- **Hartă live**: scene, echipe și incidente pe o hartă interactivă a festivalului.
- **Centru de comandă**: managerii văd situația operațională în timp real.
- **Offline-first**: personalul raportează fără internet; datele se sincronizează când revine conexiunea.

### Exemplu

1. Un angajat raportează *aglomerație la intrarea principală*.
2. AI-ul clasifică incidentul (severitate, tip), recomandă departamentul responsabil (Securitate) și propune acțiuni.
3. Managerul aprobă din centrul de comandă.
4. Echipa de securitate primește sarcina pe telefon și marchează progresul.
5. Incidentul se închide pe hartă.

## Pornire

```
npm install
npm run dev
```

Apoi deschide http://localhost:3000. Centrul de comandă e la `/command-center`, aplicația de teren la `/field`.

## Structura și branch-urile

O singură aplicație, pe aceleași tipuri, aceleași date și același design.

| Folder | Ce conține | Branch | Responsabil |
|--------|------------|--------|-------------|
| `app/command-center/` | dashboard | `command-center` | TBD |
| `app/incidents/`, `lib/ai/` | AI Incident Manager, AI triage | `ai-incidents` | Vlad Garconita |
| `app/field/` | aplicația de teren | `field-app` | TBD |
| `app/audit/` | istoric | `audit` | TBD |
| `components/map-3d/` | harta 3D | `map-3d` | Dragoș |
| `lib/incident-store.tsx` | baza de date și sincronizarea | `backend/data-sync` | TBD |
| `docs/` | scenariu demo | `docs/product-demo` | TBD |
| `docs/` | pitch | `docs/pitch` | TBD |

Fișiere comune, se schimbă doar după ce anunțați echipa:

- `lib/types.ts`: tipurile de date
- `lib/mock-data.ts`: datele simulate
- `components/ui/`: butoane, câmpuri, culori

Reguli:

- Harta 3D păstrează proprietățile `FestivalMapProps`. Versiunea 2D rămâne ca rezervă.
- Auriul se folosește doar pentru ce așteaptă decizia managerului.
- AI-ul recomandă, managerul aprobă. Datele sunt simulate.

## Status

Faza 1 (structură, design, navigație, tipuri, date demo). Datele stau deocamdată în memoria browserului, iar recomandările AI sunt date demo până la conectarea modulelor.

- [Planul de produs](docs/PRODUCT.md)
- [Plan inițial](docs/PLAN.md)
- [Rezumatul regulamentului](docs/RULES.md)

## Transparență (cerută de Art. 5.2)

Lista se completează pe parcurs: biblioteci, componente open-source, seturi de date, instrumente AI folosite și ce parte a fost generată sau asistată de AI.

| Ce | Pentru ce | Generat/asistat de AI? |
|----|-----------|------------------------|
| Next.js, React, TypeScript, Tailwind CSS, ESLint | aplicația web | Nu (open-source) |
| Schibsted Grotesk, Big Shoulders (Google Fonts) | fonturi | Nu (open-source) |
| Claude Code (Claude Opus 5.5) | structura, designul și codul din Faza 1, documentația | Da, generat de AI |
| NOVA Fest 2027: zone, echipe, incidente | date demo inventate | Da, generat de AI |
