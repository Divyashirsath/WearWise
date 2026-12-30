-- Favourite clothes. Adds one column; existing items start as not favourite.
alter table public.clothes add column if not exists favourite boolean not null default false;
