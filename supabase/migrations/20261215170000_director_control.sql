-- Directorul operațional gestionează orice incident: modifică, mută echipa, închide, redeschide, șterge.
-- Aplicația nu are conturi, iar cheia publică e în site, deci drepturile astea NU se dau rolului anon:
-- trec prin funcții care cer codul directorului. Codul se setează separat, nu se scrie în repo:
--   insert into private.director_access (code_hash)
--   values (extensions.crypt('CODUL', extensions.gen_salt('bf', 8)))
--   on conflict (id) do update set code_hash = excluded.code_hash;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.director_access (
  id boolean primary key default true check (id),
  code_hash text not null
);
alter table private.director_access enable row level security;
revoke all on private.director_access from public, anon, authenticated;

create function private.require_director(code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from private.director_access access
    where access.code_hash = extensions.crypt(left(coalesce(code, ''), 72), access.code_hash)
  ) then
    raise exception 'Cod de director greșit' using errcode = '42501';
  end if;
end;
$$;
revoke execute on function private.require_director(text) from public, anon, authenticated;

-- Regulile obișnuite rămân pentru toți; doar funcția de mai jos le ocolește.
-- current_user e anon pentru orice cerere directă, deci setarea singură nu ajunge.
create or replace function public.incidents_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  actor text;
begin
  if current_user not in ('anon', 'authenticated')
    and current_setting('festival.director_edit', true) = 'on' then
    return new;
  end if;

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
revoke execute on function public.incidents_before_update() from public, anon, authenticated;

create function public.director_check(code text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_director(code);
end;
$$;

-- Scrie starea completă aleasă de director. `expected_steps` = câți pași avea istoricul pe ecranul lui:
-- dacă între timp echipa sau managerul a schimbat ceva, nu se suprascrie nimic și nu se întoarce niciun rând.
create function public.director_update_incident(
  code text,
  incident_id text,
  expected_steps integer,
  new_description text,
  new_zone_id text,
  new_triage jsonb,
  new_status text,
  new_team_id text
)
returns setof public.incidents
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_director(code);

  if new_status in ('analizat', 'aprobat', 'in_lucru') and new_triage is null then
    raise exception 'Lipsește analiza incidentului' using errcode = '23514';
  end if;
  if new_status in ('aprobat', 'in_lucru') and new_team_id is null then
    raise exception 'Lipsește echipa' using errcode = '23514';
  end if;
  if new_status in ('raportat', 'analizat') and new_team_id is not null then
    raise exception 'Echipa se alege la aprobare' using errcode = '23514';
  end if;

  perform set_config('festival.director_edit', 'on', true);
  return query
    update public.incidents item
    set description = new_description,
        zone_id = new_zone_id,
        -- pinul arăta locul din zona veche
        pos_x = case when item.zone_id = new_zone_id then item.pos_x end,
        pos_y = case when item.zone_id = new_zone_id then item.pos_y end,
        triage = new_triage,
        status = new_status,
        team_id = new_team_id,
        history = case
          when item.status = new_status and item.team_id is not distinct from new_team_id then item.history
          else item.history || jsonb_build_array(
            jsonb_build_object('at', now(), 'status', new_status, 'actor', 'Director operațional')
          )
        end
    where item.id = incident_id and jsonb_array_length(item.history) = expected_steps
    returning item.*;
  perform set_config('festival.director_edit', 'off', true);
end;
$$;

-- Șterge doar incidentele din listă, deci un raport sosit între timp nu dispare. Jurnalul lor se șterge odată cu ele.
create function public.director_delete_incidents(code text, incident_ids text[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  deleted integer;
begin
  perform private.require_director(code);
  delete from public.incidents item where item.id = any (incident_ids);
  get diagnostics deleted = row_count;
  return deleted;
end;
$$;

revoke execute on function public.director_check(text) from public, authenticated;
revoke execute on function public.director_update_incident(text, text, integer, text, text, jsonb, text, text) from public, authenticated;
revoke execute on function public.director_delete_incidents(text, text[]) from public, authenticated;
grant execute on function public.director_check(text) to anon;
grant execute on function public.director_update_incident(text, text, integer, text, text, jsonb, text, text) to anon;
grant execute on function public.director_delete_incidents(text, text[]) to anon;
