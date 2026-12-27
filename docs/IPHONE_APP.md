# Aplicația de iPhone (Field App)

Field App-ul, instalat pe iPhone cu Capacitor. E același cod ca pe site: se schimbă o dată, se face build de două ori. Restul (Centrul de comandă, Istoric) rămâne pe web și se deschide în Safari.

## Instalare pe telefon (gratis, cu Apple ID)

1. Instalează Xcode din App Store, deschide-l o dată și acceptă componentele iOS.
2. În terminal: `sudo xcode-select -s /Applications/Xcode.app`
3. Xcode → Settings → Accounts → adaugă Apple ID-ul.
4. Fă build-ul:
   - `npm run ios:demo`: doar date locale, pentru repetiții. Nu atinge baza.
   - `npm run ios:build`: **baza reală** din `.env.local`. Telefonul poate trimite echipe la incidente noi.
5. `npm run ios:open`, apoi App → Signing & Capabilities → Team: numele tău (Personal Team).
6. Leagă iPhone-ul prin cablu, alege-l sus în Xcode și apasă ▶.
7. Pe iPhone, prima dată: Configurări → Confidențialitate și securitate → Mod dezvoltator (repornește), apoi Configurări → General → VPN și gestionare dispozitiv → ai încredere în dezvoltator.

## Actualizare după schimbările colegilor

Telefonul **nu** se actualizează singur la `git pull`. Cu iPhone-ul legat prin cablu:

- `npm run telefon`: aduce `main`, face build-ul demo și îl instalează.
- `npm run telefon:real`: la fel, dar cu **baza reală**.

Datele salvate pe telefon rămân. Comanda afișează data expirării, dar **nu o prelungește** cât timp profilul Apple curent e valabil. Verifică data înainte de prezentare.

## Limite

| Limită | Ce facem |
| --- | --- |
| Cu Apple ID gratuit aplicația **expiră după 7 zile** | Reinstalează cu 1–2 zile înainte de prezentare |
| Fără push (cere cont de 99 $/an) | Alertele vin cu aplicația deschisă sau abia trecută în fundal; nu cu ea închisă |
| NFC pe iPhone cere același cont | Brățările demonstrative din ecranul de scanare |
| Fără TestFlight | Fiecare iPhone se instalează prin cablu |

## Pentru dezvoltare

- `NEXT_PUBLIC_MOBILE=1` pornește build-ul static (`out/`), numai din fișierele `*.mobile.tsx`. **Un ecran nou în `app/field` are nevoie și de `page.mobile.tsx`**; un test verifică asta.
- Linkurile spre incidente și apeluri: `incidentHref` / `callHref` din `lib/mobile.ts`, nu scrise de mână.
- Vibrații, GPS, notificări și rutele de pe server: numai prin `lib/native.ts`. Aplicația cheamă rutele de pe site (`NEXT_PUBLIC_SITE_URL`, implicit site-ul publicat), prin cereri native, deci serverul nu are nevoie de CORS.
- O rută nouă din `app/api` merge în aplicație abia după ce e publicată.
- Build-ul iOS folosește și el `.next`: rulează `npm run build` înainte de `npm start`.
- `ios/` e proiectul Xcode; `ios/App/App/public` se generează.
