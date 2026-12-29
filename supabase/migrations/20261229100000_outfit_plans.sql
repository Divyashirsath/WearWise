-- One planned outfit per user per date. Adds a table; changes no existing data.
create table if not exists public.outfit_plans (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  planned_on date not null,
  event text not null default '' check (length(event) <= 200),
  item_ids uuid[] not null default '{}',
  primary key (user_id, planned_on)
);
alter table public.outfit_plans enable row level security;
do $$ begin
  create policy "own outfit plans" on public.outfit_plans to authenticated
    using (auth.uid() = user_id)
    with check (auth.uid() = user_id and not exists (
      select 1 from unnest(item_ids) as i(item_id)
      where not exists (select 1 from public.clothes c where c.id = i.item_id and c.user_id = auth.uid())));
exception when duplicate_object then null; end $$;
grant select, insert, update, delete on public.outfit_plans to authenticated;
