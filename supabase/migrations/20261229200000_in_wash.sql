-- Laundry status. Adds one column; existing items default to "not in the wash".
alter table public.clothes add column if not exists in_wash boolean not null default false;
