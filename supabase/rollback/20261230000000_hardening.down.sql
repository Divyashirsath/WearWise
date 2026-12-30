update storage.buckets set file_size_limit = null, allowed_mime_types = null where id = 'wardrobe';
alter table public.clothes drop constraint if exists clothes_name_length;
alter table public.outfits drop constraint if exists outfits_item_count;
drop trigger if exists limit_clothes on public.clothes;
drop function if exists public.limit_clothes();
