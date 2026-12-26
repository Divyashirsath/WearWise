-- WearWise base schema, row level security and storage.
--
-- Safe to re-run: it only creates what is missing. It never drops a table,
-- alters existing rows or replaces an existing policy.
-- After this file, run the files in supabase/migrations/ in name order.

begin;

-- Stop early, changing nothing, if an older table without an owner exists.
do $$
declare t text;
begin
  foreach t in array array['clothes','outfits'] loop
    if to_regclass('public.' || t) is not null and not exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = t and column_name = 'user_id'
    ) then
      raise exception 'public.% exists without a user_id column. Nothing was changed; this table needs a hand-written migration that keeps its data.', t;
    end if;
  end loop;
end $$;

create table if not exists public.clothes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null,
  category    text not null default 'top'
                check (category in ('top', 'bottom', 'dress', 'shoes', 'outerwear', 'accessory')),
  color       text not null default '#9CA3AF',
  occasions   text[] not null default '{}'
                check (occasions <@ array['office','college','casual','party','sport','date']),
  image_path  text,
  created_at  timestamptz not null default now()
);
create index if not exists clothes_user_created_idx on public.clothes (user_id, created_at desc);

create table if not exists public.outfits (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  occasion    text not null,
  item_ids    uuid[] not null,
  worn_at     timestamptz not null default now()
);
create index if not exists outfits_user_recent_idx on public.outfits (user_id, worn_at desc);

alter table public.clothes enable row level security;
alter table public.outfits enable row level security;

insert into storage.buckets (id, name, public)
values ('wardrobe', 'wardrobe', false)
on conflict (id) do update set public = false;

do $$
declare
  own_file constant text := $q$bucket_id = 'wardrobe' and (storage.foldername(name))[1] = auth.uid()::text$q$;
  p record;
begin
  for p in select * from (values
    ('public','clothes','own clothes','all','using (auth.uid() = user_id) with check (auth.uid() = user_id)'),
    ('public','outfits','own outfits','all','using (auth.uid() = user_id) with check (auth.uid() = user_id)'),
    ('storage','objects','read own wardrobe files','select', format('using (%s)', own_file)),
    ('storage','objects','upload own wardrobe files','insert', format('with check (%s)', own_file)),
    ('storage','objects','update own wardrobe files','update', format('using (%s)', own_file)),
    ('storage','objects','delete own wardrobe files','delete', format('using (%s)', own_file))
  ) as v(s, t, n, cmd, body) loop
    if not exists (select 1 from pg_policies where schemaname = p.s and tablename = p.t and policyname = p.n) then
      execute format('create policy %I on %I.%I for %s %s', p.n, p.s, p.t, p.cmd, p.body);
    end if;
  end loop;
end $$;

commit;
