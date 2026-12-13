# Audit · Operational Intelligence

A new tab in `/audit` (**Operational Intelligence**), next to David's Register and Daily report.
It reuses his model (`app/audit/history-model.ts`): the same records built from the `incidents` and
`incident_events` tables. No data is invented: whatever cannot be measured is shown as "nemăsurabil" (not measurable).

## Sections
- **Audit overview**: 8 KPIs. Each has an explanation (tooltip) and a comparison with the previous day, shown only when both days have at least 3 measurements. Below them is a factual summary built from the numbers, without AI.
- **Incident analytics**: hour-by-hour evolution (total / categories / severity / critical only), distribution by category (the app's taxonomy) or by department, severity breakdown, and the incident list (the ID opens the full timeline in the Register).
- **Team performance**: response time per department, interventions, incidents resolved per team, the trend across days, and a detail table (notified, assigned, arrival, reinforcements, declined, unanswered, completion rate). It is not a ranking: the severity of the assigned incidents is shown next to the times.
- **Risk heatmap**: schematic map of the zones (the same coordinates as the 3D map, `ZONES`) with green/yellow/orange/red levels. A selected zone shows count, severity, incident types, repeated problems, average response and its evolution through the day.
  - Transparent score: severity weights (critical 4, high 2.5, medium 1, low 0.5, not analysed 1), +1 per crowd/access incident, +1 per repeated category, +2 if the average response is over 10 min.
  - The geometry is isolated in `schematicShapes()`. When the 3D map exposes real outlines, only the adapter is replaced.
- **Incident timeline**: every step of the day (reports, analyses, notifications, responses, arrivals, decisions, resolutions) in chronological order. Filters: day, incident, department, severity, zone, event type.
- **AI insights**: problems, team performance, recommendations and the day's conclusion. Each item cites evidence (`zone:…`, `team:…`, `incident:…`).
- **Daily reports archive**: one report per operational day, with its status (provisional / final).

## Operational day
A day runs from `06:00` to `06:00` festival time (`Europe/Bucharest`), so an incident at 02:00 belongs to the previous evening.
- Change it with `NEXT_PUBLIC_AUDIT_DAY_START_HOUR` (0–23).
- David's tabs keep the calendar day (midnight), as his tests require.

## Reports, with no new table
A report is a deterministic calculation over the data saved in Supabase:
- recalculating it gives the same result, so there are no duplicates;
- the day ends at the closing hour, and the report becomes **final** on its own;
- **Generează raportul** (Generate report) recalculates it on demand.
- The AI conclusions are saved in the browser (`localStorage`), tied to the day and the filters. When new data appears, the page flags the analysis as outdated.
- To keep reports on the server, add a `daily_audit_reports` table (festival, day, report JSON, AI JSON, generated_at). That is a later step.

## AI
`POST /api/ai/audit` (server only, same provider as the app: `AI_PROVIDER`, `AI_MODEL`, `GROQ_API_KEY` / `ANTHROPIC_API_KEY`).
- **What it receives:** only figures and labels (`app/audit/intel/facts.ts`). No people's names, no report text.
- **Server-side check** (`verifyInsights`):
  - any conclusion without valid evidence is dropped;
  - any conclusion containing a number that doesn't appear in the data is dropped;
  - the number of dropped conclusions is shown on the page.
- **What it cannot do:** the AI modifies nothing.

## Export
- **PDF**: the executive report (logo, festival, day, summary, KPIs, charts, teams, heatmap, timeline, AI, recommendations) opens in the print dialog. Choose "Save as PDF". The charts are SVG, so they are actually in the document.
- **Excel**: a real `.xlsx` file generated without libraries (`app/audit/intel/xlsx.ts`), with the sheets Overview, Incidents, Teams Performance, Zones & Risk, Timeline and AI Insights.
  - Each sheet has a frozen header and an automatic filter.
  - Numbers stay numbers, and times are sortable text (`AAAA-LL-ZZ HH:MM:SS`, i.e. YYYY-MM-DD HH:MM:SS).

## Permissions: limitation
The app has no login on the server: every client uses the public Supabase key, and roles live only on the device. So:
- **Field App staff or team lead on this device:** Audit is not shown.
- **Manager:** sees only their department.
- **No field session (the director's workstation):** full access.

**This is an interface restriction, not data protection.** The data stays readable with the public key.
- **Real protection needs:** Supabase Auth with per-role RLS, plus server-side checks on exports and on `/api/ai/audit`.
- **Who:** Vlad (the database).

## Tests
- `tests/audit-intel.test.ts` covers:
  - operational day and DST;
  - filters;
  - comparison thresholds;
  - team and zone metrics;
  - timeline order;
  - the AI check, which drops invented numbers;
  - a valid `.xlsx` file.
- Also run against the real data in Supabase (read-only):
  - the report;
  - the Excel file, checked with openpyxl;
  - the AI with real facts.
