-- Read-only. Run in the Supabase SQL Editor BEFORE applying the migration.
select table_name, column_name, data_type, column_default
from information_schema.columns where table_schema = 'public' order by 1, ordinal_position;
-- Permissive policies combine with OR: any unexpected row here can widen access.
select schemaname, tablename, policyname, roles, cmd, qual, with_check
from pg_policies where schemaname in ('public','storage') order by 1, 2, 3;
select relname, relrowsecurity from pg_class
where relnamespace = 'public'::regnamespace and relkind = 'r';
