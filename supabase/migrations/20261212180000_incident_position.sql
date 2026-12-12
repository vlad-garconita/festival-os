-- Locul exact al incidentului, în unitățile hărții (ZONES din lib/mock-data.ts). Opțional.
alter table public.incidents
  add column pos_x double precision check (pos_x between 0 and 1000),
  add column pos_y double precision check (pos_y between 0 and 1000),
  add constraint incidents_position_complete check ((pos_x is null) = (pos_y is null));

grant insert (pos_x, pos_y) on public.incidents to anon;
