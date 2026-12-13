-- WearWise — schema, row level security and storage policies
--
-- How to apply: Supabase dashboard -> SQL Editor -> paste -> Run.
--
-- This replaces an earlier prototype `clothes` table. That table had columns
-- (name, category, color, image_url), a bigint primary key and no owner column,
-- so it could not satisfy the security policies below — and its image_url held
-- local file:// paths that were meaningless on any other device.
--
-- The script drops it first. Check that it is empty before running:
--
--     select count(*) from public.clothes;   -- expect 0
--
-- Anything in there is lost, so copy it out first if you want to keep it.

-- ---------------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------------

drop table if exists public.clothes cascade;
drop table if exists public.outfits cascade;

create table public.clothes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  name        text not null,
  category    text not null default 'top'
                check (category in ('top', 'bottom', 'dress', 'shoes', 'outerwear', 'accessory')),
  color       text not null default '#9CA3AF',
  occasions   text[] not null default '{}'
                check (occasions <@ array['office','college','casual','party','sport','date']),
  image_path  text,
  created_at  timestamptz not null default now()
);

create index clothes_user_created_idx on public.clothes (user_id, created_at desc);

create table public.outfits (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  occasion    text not null,
  -- Must match the type of clothes.id, or inserts fail at runtime with a cast
  -- error that is painful to trace back to here.
  item_ids    uuid[] not null,
  worn_at     timestamptz not null default now()
);

create index outfits_user_recent_idx on public.outfits (user_id, worn_at desc);

-- ---------------------------------------------------------------------------
-- 2. Row level security
--
-- Every table is private to its owner. The client never passes a user_id to
-- filter on — Postgres derives it from the JWT, so a forged request cannot
-- reach another user's rows.
-- ---------------------------------------------------------------------------

alter table public.clothes enable row level security;
alter table public.outfits enable row level security;

create policy "own clothes" on public.clothes
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "own outfits" on public.outfits
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- 3. Storage
--
-- The `wardrobe` bucket is private. Objects live under `<user_id>/<uuid>.jpg`
-- so the same foldername() predicate can gate reads, writes and deletes.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('wardrobe', 'wardrobe', false)
on conflict (id) do update set public = false;

drop policy if exists "read own wardrobe files" on storage.objects;
create policy "read own wardrobe files" on storage.objects
  for select
  using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "upload own wardrobe files" on storage.objects;
create policy "upload own wardrobe files" on storage.objects
  for insert
  with check (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "update own wardrobe files" on storage.objects;
create policy "update own wardrobe files" on storage.objects
  for update
  using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "delete own wardrobe files" on storage.objects;
create policy "delete own wardrobe files" on storage.objects
  for delete
  using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = auth.uid()::text);
