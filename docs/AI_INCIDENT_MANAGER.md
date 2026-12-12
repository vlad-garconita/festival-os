# AI Incident Manager

Sistem de sprijin pentru decizie: transformă rapoartele din teren în analiză, severitate recomandată,
soluție, echipe de notificat, mesaj scurt, recomandări de escaladare și rezumat pentru audit.
**AI-ul recomandă. Managerul decide.** Excepție: incidentele ridicate și critice pleacă automat, vezi `EMERGENCY_DISPATCH.md`.

## Arhitectură

| Rol | Fișier |
|---|---|
| `AIProvider` (abstracție de furnizor) | `lib/ai/server/provider.ts` |
| Prompt de sistem | `lib/ai/server/prompt.ts` |
| `IncidentAIService` / `IncidentTriageService` | `lib/ai/server/service.ts` |
| Endpoint | `app/api/ai/incident/route.ts` (`POST /api/ai/incident`) |
| `StaffMatchingService` (eligibilitate deterministă) | `lib/ai/staff-matching.ts` |
| Construirea intrării din date reale | `lib/ai/context.ts` |
| `IncidentAIValidator` | `lib/ai/validator.ts` |
| Schema răspunsului (Zod) | `lib/ai/schema.ts` |
| Legătura cu `incidents.triage` | `lib/ai/triage.ts` |
| Flux client (aprobare, override, valuri) + `NotificationService` + `AuditService` | `lib/field/ai-actions.ts`, `lib/field/events.tsx` |

Furnizorul implicit e Groq, pe planul gratuit (`lib/ai/server/groq.ts`): modelul `openai/gpt-oss-120b`, cu
`openai/gpt-oss-20b` ca rezervă când primul e la limită. Limitele gratuite sunt mici (aproximativ 8.000 de tokeni pe minut
de model), deci cam o analiză pe minut de model. Claude rămâne disponibil cu `AI_PROVIDER=anthropic`, cu plată.
Pentru alt furnizor: o clasă care
implementează `AIProvider` + o ramură în `getProvider()`. Cheia stă doar pe server.

## Moduri

- **INITIAL_TRIAGE** — rulează automat după ce raportul ajunge în baza de date (telefonul care l-a trimis cere analiza o dată)
  sau manual din `/field/manager`. Dacă telefonul nu apucă, centrul de comandă deschis o cere după circa 30 s
  (`lib/ai/backup-triage.ts`, cel mult 3 încercări). Rezultatul se salvează în `incidents.triage` (`raportat → analizat`).
- **MANAGER_OVERRIDE** — managerul modifică sau respinge. Instrucțiunea lui devine `solution_summary`; AI-ul adaptează doar
  echipele și mesajul. `audit_summary` începe cu „OVERRIDE MANAGER:” (validatorul impune asta).
- **WAVE_ESCALATION_OR_REROUTE** — după NU POT / OCUPAT sau o cerere de întăriri. Raza crește pe valuri
  (`AI_WAVE_RADII_METERS`, implicit 50 / 150 / 400 m); se exclud echipele deja notificate și cele care au refuzat.

## Ce e determinist (nu lăsat pe seama modelului)

Calculate din date reale înainte de apelul AI, apoi impuse de validator:

- echipele eligibile pe val (activ, nerefuzat, nenotificat, în rază; regula de excepție pe ultimul val);
- echipe ocupate: au alt incident `aprobat` / `in_lucru`;
- clusterul: rapoarte în aceeași zonă în ±15 minute, `reports_count_last_10m` din ultimele 10;
- distanța între centrele zonelor × `FESTIVAL_METERS_PER_MAP_UNIT`; timpul estimat la 1,2 m/s;
- protecția zonelor critice (porți, punct medical): nota se adaugă dacă modelul a omis-o;
- `MAX_EMERGENCY_OVERRIDE` pentru CRITICAL, altfel preferința zonei (scenă → zgomot mare, punct medical → vibrație discretă);
- mesajul de notificare max 20 de cuvinte.

Validatorul **respinge** orice răspuns cu personal inexistent sau în afara schemei; elimină echipele neeligibile și
reconstruiește `ping_targets` și `primary_staff` din datele noastre, ca distanța și reperul să nu poată fi inventate.

## Lacune de date (declarate modelului în `data_gaps`)

- Unitatea de personal e echipa (`TEAMS`), nu angajatul — nu există încă tabelă de personal.
- Bateria, semnalul și sfârșitul turei nu sunt raportate: valorile sunt `null`, nu inventate.
- Distanțele sunt între zone pe harta de simulare, nu GPS.

## Eșec AI

Fără cheie, la timeout, refuz, JSON invalid sau personal inventat, endpoint-ul răspunde `{ ok: false, reason }` (HTTP 200).
Incidentul rămâne neschimbat; managerul vede „Analiza AI indisponibilă” cu motivul și poate face **triaj manual**
(`source: "manual"`), apoi aprobă normal. Fiecare eșec e scris în jurnal.

## Contract HTTP

```http
POST /api/ai/incident
{ "mode": "INITIAL_TRIAGE" | "MANAGER_OVERRIDE" | "WAVE_ESCALATION_OR_REROUTE",
  "incident_id": "…", "ping_wave": 2, "already_pinged_ids": ["sec-1"], "declined_or_unavailable_ids": ["sec-1"],
  "reinforcements_requested": false, "field_update_context": "…", "manager_custom_solution": "…" }
→ { "ok": true, "analysis": AIIncidentAnalysis, "provider", "model", "input", "corrections": [] }
→ { "ok": false, "reason": "…", "detail"?: "…", "input"?: … }
```

Limită: 20 de cereri / minut / IP (în memoria instanței). Modelul primește descrierile incidentelor, zonele și numele echipelor; numele raportorului (`reported_by`)
și orice date de contact nu se trimit.

## Limite

- Severitatea AI e o recomandare, nu înlocuiește serviciile de urgență sau judecata profesională.
- Notificarea e o înregistrare în jurnal + vibrație pe telefonul echipei, nu SMS / push nativ.
  „Livrat” apare doar după confirmarea (`ack`) scrisă de telefonul echipei.
