@AGENTS.md

# FESTIVAL OS

Management operațional pentru festivaluri. Next.js 16, React 19, Tailwind 4, three.js, Supabase, Vercel. Structura și responsabilii sunt în `README.md`; regulile de business, în `docs/` (`HIERARCHY.md`, `EMERGENCY_DISPATCH.md`).

## Verificare

- `npx tsc --noEmit && npm run lint && npm test && npm run build`
- În browser, doar pe date locale, cu variabilele goale: `NEXT_PUBLIC_SUPABASE_URL= NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY= GROQ_API_KEY= npx next dev -p 3111`
- Nu testa pe baza reală. Un Centru de comandă deschis poate trimite singur echipe la incidentele noi.

## Baza de date

- E una singură, comună echipei și site-ului. Salvează o copie înainte de orice ștergere sau modificare în masă.
- Orice schimbare de structură are un fișier în `supabase/migrations/`, testat întâi pe un Postgres local.
- Cheia publică e în site, deci regulile din interfață nu protejează nimic. Ce e permis se decide în baza de date.
- Aplicația nu are conturi. Doar acțiunile directorului cer un cod, verificat în baza de date.

## Publicare

- Push pe `main` publică site-ul. Commit și push doar la cerere; lucrul curent e pe `backend/data-sync`.
- Ordinea: întâi baza de date, aplicată și verificată, apoi interfața care depinde de ea.
- După publicare, verifică site-ul, nu doar statusul din GitHub: https://festival-os-eta.vercel.app
- Repo-ul e public: fără chei, coduri sau date personale în fișiere ori în commituri. Secretele stau în `.env.local`.

## Cod și interfață

- Textele și comentariile sunt în română, scurte și simple.
- Folosește componentele din `components/ui/` și culorile din tokens. Cyan = decizia managerului, violet = AI.
- `lib/types.ts`, `lib/mock-data.ts` și `components/ui/` sunt comune: spune când le schimbi.
- Testează logica în `tests/`. Pune-o în funcții simple din `lib/`, nu în componente.
