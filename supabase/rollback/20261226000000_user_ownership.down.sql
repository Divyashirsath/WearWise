-- Restores the previous schema.sql behaviour. Keeps all data.
-- Warning: without the defaults, the app can no longer save clothes or outfits.
-- If your database already had these defaults before the migration, skip the two ALTER COLUMN lines.
begin;
alter table public.clothes alter column user_id drop default;
alter table public.outfits alter column user_id drop default;
alter policy "own clothes" on public.clothes to public;
alter policy "own outfits" on public.outfits to public
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
alter policy "read own wardrobe files" on storage.objects to public;
alter policy "upload own wardrobe files" on storage.objects to public;
alter policy "delete own wardrobe files" on storage.objects to public;
alter policy "update own wardrobe files" on storage.objects to public
  with check (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = auth.uid()::text);
commit;
