-- Removing a file needs a lookup first, so users must be able to see
-- the files in their own folder.
create policy "read own pet photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'pet-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
