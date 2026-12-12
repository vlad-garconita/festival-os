alter table public.incidents
  add constraint incidents_description_not_blank check (char_length(btrim(description)) >= 3),
  add constraint incidents_photo_https check (photo_url ~ '^https://'),
  add constraint incidents_triage_shape check (
    triage is null or (
      coalesce(char_length(triage ->> 'type') between 1 and 80, false)
      and coalesce(char_length(triage ->> 'summary') between 1 and 600, false)
      and coalesce(triage ->> 'severity' in ('critica', 'ridicata', 'medie', 'scazuta'), false)
      and coalesce(triage ->> 'departmentId' in ('securitate', 'medical', 'tehnic', 'logistica', 'curatenie'), false)
      and coalesce(triage ->> 'source' in ('ai', 'manual', 'demo'), false)
      and case
        when jsonb_typeof(triage -> 'actions') = 'array'
        then jsonb_array_length(triage -> 'actions') between 1 and 10
          and not jsonb_path_exists(triage, 'strict $.actions[*] ? (@.type() != "string")')
        else false
      end
    )
  );
