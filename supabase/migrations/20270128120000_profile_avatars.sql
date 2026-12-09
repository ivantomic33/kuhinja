-- =============================================================================
-- profile_avatars: own profile photo (Podešavanja → Moj nalog).
-- The client compresses the photo to a small WebP/JPEG; the server action
-- uploads it to avatars/<uid>/avatar and stores only a version stamp, so a
-- user can never point their avatar at an arbitrary URL.
-- Idempotent.
-- =============================================================================

alter table public.profiles
  add column if not exists avatar_version bigint
  check (avatar_version is null or avatar_version > 0);

comment on column public.profiles.avatar_version is
  'Epoch ms of the last avatar upload (cache-buster); null = no photo.';

grant update (avatar_version) on public.profiles to authenticated;

-- Public read (avatars show in the app shell); 256 KB cap is for the
-- already-compressed file — the client rejects originals over 1 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 262144, array['image/webp', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Avatar owner can read" on storage.objects;
drop policy if exists "Avatar owner can upload" on storage.objects;
drop policy if exists "Avatar owner can update" on storage.objects;
drop policy if exists "Avatar owner can delete" on storage.objects;

-- Upsert needs select + insert + update on the owner's own folder.
create policy "Avatar owner can read"
  on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Avatar owner can upload"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Avatar owner can update"
  on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Avatar owner can delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
