-- Server-side limits. Deletes and changes no existing rows. Safe to run again.
begin;
-- Photos: images only, 10 MB at most.
update storage.buckets
   set file_size_limit = 10485760, allowed_mime_types = array['image/jpeg','image/png','image/webp','image/heic']
 where id = 'wardrobe';

-- "not valid": new writes are checked, existing rows are left alone.
alter table public.clothes drop constraint if exists clothes_name_length;
alter table public.clothes add constraint clothes_name_length check (char_length(btrim(name)) between 1 and 80) not valid;
alter table public.outfits drop constraint if exists outfits_item_count;
alter table public.outfits add constraint outfits_item_count check (cardinality(item_ids) between 1 and 10) not valid;

-- At most 1000 garments per person, so one account cannot fill the database.
create or replace function public.limit_clothes() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (select count(*) from public.clothes where user_id = new.user_id) >= 1000 then
    raise exception 'Your wardrobe is full (1000 items).';
  end if;
  return new;
end $$;
create or replace trigger limit_clothes before insert on public.clothes
  for each row execute function public.limit_clothes();
commit;
