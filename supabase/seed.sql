delete from public.incidents where true;

insert into public.incidents
  (id, description, zone_id, photo_url, reported_by, reported_at, status, triage, team_id, history)
values
  ('INC-104', 'Aglomerație mare la Intrarea Principală, coada ajunge până în parcare și lumea împinge.', 'poarta-a', null, 'Personal acces', '2026-07-10T18:42:00Z', 'analizat',
    '{"type":"Aglomerație","severity":"critica","departmentId":"securitate","summary":"Flux blocat la intrarea principală, cu risc de îmbulzeală.","actions":["Deschideți culoarele de rezervă de la Intrarea Principală","Redirecționați publicul nou spre Intrarea Camping","Trimiteți o echipă la capătul cozii"],"source":"demo"}'::jsonb,
    null,
    '[{"at":"2026-07-10T18:42:00Z","status":"raportat","actor":"Personal acces"},{"at":"2026-07-10T18:42:08Z","status":"analizat","actor":"AI"}]'::jsonb),
  ('INC-103', 'Persoană leșinată lângă gardul din fața Scenei Principale, probabil din cauza căldurii.', 'main-stage', null, 'Personal scenă', '2026-07-10T18:35:00Z', 'in_lucru',
    '{"type":"Urgență medicală","severity":"critica","departmentId":"medical","summary":"Persoană inconștientă în zona din față a scenei de pe plajă.","actions":["Trimiteți echipa medicală cea mai apropiată","Eliberați culoarul din stânga scenei","Pregătiți apă și umbră la Punctul Medical Central"],"source":"demo"}'::jsonb,
    'med-2',
    '[{"at":"2026-07-10T18:35:00Z","status":"raportat","actor":"Personal scenă"},{"at":"2026-07-10T18:35:07Z","status":"analizat","actor":"AI"},{"at":"2026-07-10T18:35:40Z","status":"aprobat","actor":"Manager"},{"at":"2026-07-10T18:36:15Z","status":"in_lucru","actor":"med-2"}]'::jsonb),
  ('INC-102', 'A căzut curentul la patru standuri din Food Court Promenadă.', 'food-court', null, 'Personal food court', '2026-07-10T18:28:00Z', 'aprobat',
    '{"type":"Pană de curent","severity":"ridicata","departmentId":"tehnic","summary":"Patru standuri fără curent, posibil un singur circuit.","actions":["Verificați tabloul electric din zonă","Opriți consumatorii mari înainte de repornire"],"source":"demo"}'::jsonb,
    'teh-1',
    '[{"at":"2026-07-10T18:28:00Z","status":"raportat","actor":"Personal food court"},{"at":"2026-07-10T18:28:09Z","status":"analizat","actor":"AI"},{"at":"2026-07-10T18:29:30Z","status":"aprobat","actor":"Manager"}]'::jsonb),
  ('INC-101', 'Nisip ud și apă vărsată pe pasarela de lemn de lângă Scena Sunset, se alunecă.', 'sunset-stage', null, 'Voluntar', '2026-07-10T18:05:00Z', 'rezolvat',
    '{"type":"Pericol de alunecare","severity":"medie","departmentId":"curatenie","summary":"Suprafață udă pe o zonă de trecere de pe plajă.","actions":["Semnalizați zona","Curățați și uscați pasarela"],"source":"demo"}'::jsonb,
    'cur-2',
    '[{"at":"2026-07-10T18:05:00Z","status":"raportat","actor":"Voluntar"},{"at":"2026-07-10T18:05:06Z","status":"analizat","actor":"AI"},{"at":"2026-07-10T18:06:00Z","status":"aprobat","actor":"Manager"},{"at":"2026-07-10T18:09:00Z","status":"in_lucru","actor":"cur-2"},{"at":"2026-07-10T18:17:00Z","status":"rezolvat","actor":"cur-2"}]'::jsonb);
