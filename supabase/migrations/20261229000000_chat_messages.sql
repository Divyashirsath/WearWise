-- Saved stylist chats. Adds one table; changes no existing data.
create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null check (length(content) <= 8000)
);
create index if not exists chat_messages_user_idx on public.chat_messages (user_id, id);
alter table public.chat_messages enable row level security;
do $$ begin
  create policy "own chat messages" on public.chat_messages to authenticated
    using (auth.uid() = user_id) with check (auth.uid() = user_id);
exception when duplicate_object then null; end $$;
grant select, insert, delete on public.chat_messages to authenticated;
