delete from public.incidents where true;

insert into public.incidents
  (id, description, zone_id, photo_url, reported_by, reported_at, status, triage, team_id, history)
values
  ('INC-104', 'Aglomerație mare la Poarta A, coada ajunge până la drum și lumea împinge.', 'poarta-a', null, 'Personal acces', '2026-07-10T18:42:00Z', 'analizat',
    '{"type":"Aglomerație","severity":"critica","departmentId":"securitate","summary":"Flux blocat la intrarea principală, cu risc de îmbulzeală.","actions":["Deschideți culoarele de rezervă de la Poarta A","Redirecționați publicul nou spre Poarta C","Trimiteți o echipă la capătul cozii"],"source":"demo"}'::jsonb,
    null,
    '[{"at":"2026-07-10T18:42:00Z","status":"raportat","actor":"Personal acces"},{"at":"2026-07-10T18:42:08Z","status":"analizat","actor":"AI"}]'::jsonb),
  ('INC-103', 'Persoană leșinată lângă gardul din față, la Main Stage.', 'main-stage', null, 'Personal scenă', '2026-07-10T18:35:00Z', 'in_lucru',
    '{"type":"Urgență medicală","severity":"critica","departmentId":"medical","summary":"Persoană inconștientă în zona din față a scenei.","actions":["Trimiteți echipa medicală cea mai apropiată","Eliberați culoarul din stânga scenei"],"source":"demo"}'::jsonb,
    'med-2',
    '[{"at":"2026-07-10T18:35:00Z","status":"raportat","actor":"Personal scenă"},{"at":"2026-07-10T18:35:07Z","status":"analizat","actor":"AI"},{"at":"2026-07-10T18:35:40Z","status":"aprobat","actor":"Manager"},{"at":"2026-07-10T18:36:15Z","status":"in_lucru","actor":"med-2"}]'::jsonb),
  ('INC-102', 'A căzut curentul la patru standuri din Food Court.', 'food-court', null, 'Personal food court', '2026-07-10T18:28:00Z', 'aprobat',
    '{"type":"Pană de curent","severity":"ridicata","departmentId":"tehnic","summary":"Patru standuri fără curent, posibil un singur circuit.","actions":["Verificați tabloul electric din zonă","Opriți consumatorii mari înainte de repornire"],"source":"demo"}'::jsonb,
    'teh-1',
    '[{"at":"2026-07-10T18:28:00Z","status":"raportat","actor":"Personal food court"},{"at":"2026-07-10T18:28:09Z","status":"analizat","actor":"AI"},{"at":"2026-07-10T18:29:30Z","status":"aprobat","actor":"Manager"}]'::jsonb),
  ('INC-101', 'Apă vărsată pe pasarela de lângă Sunset Stage, se alunecă.', 'sunset-stage', null, 'Voluntar', '2026-07-10T18:05:00Z', 'rezolvat',
    '{"type":"Pericol de alunecare","severity":"medie","departmentId":"curatenie","summary":"Suprafață udă pe o zonă de trecere.","actions":["Semnalizați zona","Uscați pasarela"],"source":"demo"}'::jsonb,
    'cur-2',
    '[{"at":"2026-07-10T18:05:00Z","status":"raportat","actor":"Voluntar"},{"at":"2026-07-10T18:05:06Z","status":"analizat","actor":"AI"},{"at":"2026-07-10T18:06:00Z","status":"aprobat","actor":"Manager"},{"at":"2026-07-10T18:09:00Z","status":"in_lucru","actor":"cur-2"},{"at":"2026-07-10T18:17:00Z","status":"rezolvat","actor":"cur-2"}]'::jsonb);
