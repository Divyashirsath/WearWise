-- Daily AI limit per user. Adds a table and a function; changes no existing data.
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  used int not null default 1,
  primary key (user_id, day)
);
-- No policies: users cannot read or edit counts directly.
alter table public.ai_usage enable row level security;

create or replace function public.use_ai_quota() returns boolean
language sql security definer set search_path = '' as $$
  with bump as (
    insert into public.ai_usage as u (user_id) select auth.uid() where auth.uid() is not null
    on conflict (user_id, day) do update set used = u.used + 1 where u.used < 20
    returning 1
  )
  select exists (select 1 from bump);
$$;
revoke all on function public.use_ai_quota() from public;
grant execute on function public.use_ai_quota() to authenticated;
