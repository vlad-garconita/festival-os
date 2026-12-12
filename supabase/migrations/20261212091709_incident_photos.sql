insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('incident-photos', 'incident-photos', true, 3145728, array['image/jpeg']);

create policy "Demo: oricine poate adauga o poza la raport"
on storage.objects for insert to anon
with check (bucket_id = 'incident-photos' and name ~ '^[A-Za-z0-9-]{8,64}\.jpg$');
