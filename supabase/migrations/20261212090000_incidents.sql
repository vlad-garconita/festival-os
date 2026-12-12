create table public.incidents (
  id text primary key default gen_random_uuid()::text check (char_length(id) between 1 and 64),
  description text not null check (char_length(description) between 3 and 1000),
  zone_id text not null check (char_length(zone_id) between 1 and 64),
  photo_url text check (char_length(photo_url) <= 500),
  reported_by text not null check (char_length(reported_by) between 1 and 80),
  reported_at timestamptz not null default now(),
  status text not null default 'raportat'
    check (status in ('raportat', 'analizat', 'aprobat', 'in_lucru', 'rezolvat')),
  triage jsonb,
  team_id text check (char_length(team_id) <= 64),
  history jsonb not null default '[]'::jsonb
);

create index incidents_reported_at_idx on public.incidents (reported_at desc);

create function public.incidents_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.reported_at := least(new.reported_at, now());
  if new.history = '[]'::jsonb then
    new.history := jsonb_build_array(
      jsonb_build_object('at', new.reported_at, 'status', 'raportat', 'actor', new.reported_by)
    );
  end if;
  return new;
end;
$$;

create function public.incidents_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  actor text;
begin
  if new.triage is distinct from old.triage and old.status not in ('raportat', 'analizat') then
    raise exception 'Analiza nu se mai poate schimba după aprobare';
  end if;

  if new.team_id is distinct from old.team_id
    and not (old.status = 'analizat' and new.status = 'aprobat') then
    raise exception 'Echipa se alege doar la aprobare';
  end if;

  if new.status = old.status then
    return new;
  end if;

  if (old.status, new.status) not in (
    ('raportat', 'analizat'),
    ('analizat', 'aprobat'),
    ('aprobat', 'in_lucru'),
    ('in_lucru', 'rezolvat')
  ) then
    raise exception 'Trecere nepermisă: % -> %', old.status, new.status;
  end if;

  if new.status = 'analizat' then
    if new.triage is null then
      raise exception 'Lipsește analiza incidentului';
    end if;
    actor := case when new.triage ->> 'source' = 'manual' then 'Manager' else 'AI' end;
  elsif new.status = 'aprobat' then
    if new.team_id is null then
      raise exception 'Lipsește echipa';
    end if;
    actor := 'Manager';
  else
    actor := new.team_id;
  end if;

  new.history := old.history || jsonb_build_array(
    jsonb_build_object('at', now(), 'status', new.status, 'actor', actor)
  );
  return new;
end;
$$;

revoke execute on function public.incidents_before_insert() from public, anon, authenticated;
revoke execute on function public.incidents_before_update() from public, anon, authenticated;

create trigger incidents_before_insert
before insert on public.incidents
for each row execute function public.incidents_before_insert();

create trigger incidents_before_update
before update on public.incidents
for each row execute function public.incidents_before_update();

alter table public.incidents enable row level security;

revoke all on public.incidents from anon, authenticated;
grant select on public.incidents to anon;
grant insert (id, description, zone_id, photo_url, reported_by, reported_at) on public.incidents to anon;
grant update (status, team_id, triage) on public.incidents to anon;

create policy "Demo: oricine vede incidentele"
on public.incidents for select to anon using (true);

create policy "Demo: oricine poate raporta"
on public.incidents for insert to anon
with check (status = 'raportat' and triage is null and team_id is null);

create policy "Demo: incidentele deschise pot avansa"
on public.incidents for update to anon
using (status <> 'rezolvat')
with check (true);

alter publication supabase_realtime add table public.incidents;
