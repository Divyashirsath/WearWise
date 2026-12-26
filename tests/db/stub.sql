-- Minimal stand-ins for the parts of Supabase the schema depends on.
do $$ begin create role authenticated; exception when duplicate_object then null; end $$;
create schema auth; create schema storage;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('app.uid',true),'')::uuid $f$;
create table storage.buckets(id text primary key, name text, public boolean);
create table storage.objects(bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(n text) returns text[] language sql as $f$ select (string_to_array(n,'/'))[1:array_length(string_to_array(n,'/'),1)-1] $f$;
grant usage on schema public, auth, storage to authenticated;
