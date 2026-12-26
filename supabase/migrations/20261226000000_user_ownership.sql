-- Adds owner defaults and tightens policies. No table or row is dropped or changed.
-- Undo with supabase/rollback/20261226000000_user_ownership.down.sql
begin;

alter table public.clothes alter column user_id set default auth.uid();
alter table public.outfits alter column user_id set default auth.uid();

alter table public.clothes enable row level security;
alter table public.outfits enable row level security;

alter policy "own clothes" on public.clothes to authenticated;

-- A logged outfit may only reference the signed-in user's own garments.
alter policy "own outfits" on public.outfits to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and not exists (
      select 1 from unnest(item_ids) as i(item_id)
      where not exists (select 1 from public.clothes c where c.id = i.item_id and c.user_id = auth.uid())
    )
  );

alter policy "read own wardrobe files" on storage.objects to authenticated;
alter policy "upload own wardrobe files" on storage.objects to authenticated;
alter policy "delete own wardrobe files" on storage.objects to authenticated;
alter policy "update own wardrobe files" on storage.objects to authenticated
  with check (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = auth.uid()::text);

commit;
