-- FESTIVAL OS · Field App: jurnalul operațional al incidentelor (TABELĂ NOUĂ, nu modifică incidents).
-- Un singur loc pentru: notificări (ping) și confirmarea livrării (ack), răspunsurile echipelor
-- (POT / NU POT / OCUPAT / ÎNTĂRIRI), preluarea sarcinilor de întărire (claim), mesaje de la manager,
-- deciziile managerului și fiecare rulare AI (audit).
-- Până se aplică migrarea, Field App-ul folosește automat o copie locală (vezi lib/field/events.ts).

create table public.incident_events (
  id text primary key default gen_random_uuid()::text check (char_length(id) between 1 and 64),
  incident_id text not null references public.incidents (id) on delete cascade,
  kind text not null check (kind in ('ai_analysis', 'manager_decision', 'ping', 'ack', 'response', 'claim', 'message')),
  team_id text check (char_length(team_id) <= 64),
  actor text not null check (char_length(actor) between 1 and 120),
  payload jsonb not null default '{}'::jsonb check (pg_column_size(payload) <= 32768),
  created_at timestamptz not null default now()
);

create index incident_events_incident_idx on public.incident_events (incident_id, created_at);
create index incident_events_team_idx on public.incident_events (team_id, created_at desc);

create function public.incident_events_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := least(new.created_at, now());
  return new;
end;
$$;

revoke execute on function public.incident_events_before_insert() from public, anon, authenticated;

create trigger incident_events_before_insert
before insert on public.incident_events
for each row execute function public.incident_events_before_insert();

alter table public.incident_events enable row level security;

-- Jurnal append-only: se poate citi și adăuga, nu se poate modifica sau șterge.
revoke all on public.incident_events from anon, authenticated;
grant select, insert on public.incident_events to anon;

create policy "Demo: oricine vede jurnalul operațional"
on public.incident_events for select to anon using (true);

create policy "Demo: oricine poate adăuga în jurnal"
on public.incident_events for insert to anon with check (true);

alter publication supabase_realtime add table public.incident_events;
