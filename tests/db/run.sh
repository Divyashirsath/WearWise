#!/usr/bin/env bash
# Runs the schema, migration and rollback in a throwaway local Postgres.
# Never connects to Supabase. Needs PostgreSQL server binaries installed.
set -u
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
BIN=$(dirname "$(ls /usr/lib/postgresql/*/bin/pg_ctl 2>/dev/null | head -1 || command -v pg_ctl)")
DIR=$(mktemp -d); cp -r "$ROOT/supabase" "$ROOT/tests/db" "$DIR/"; chmod -R a+rwX "$DIR"
if [ "$(id -u)" = 0 ]; then as() { su postgres -c "$*"; }; else as() { bash -c "$*"; }; fi
as "$BIN/initdb -D $DIR/data -U postgres -A trust" >/dev/null 2>&1
as "$BIN/pg_ctl -D $DIR/data -o '-k $DIR -c listen_addresses=' -l $DIR/log -w start" >/dev/null
trap 'as "$BIN/pg_ctl -D $DIR/data -m fast stop" >/dev/null; rm -rf "$DIR"' EXIT
PASS=0; FAIL=0; A=11111111-1111-1111-1111-111111111111; B=22222222-2222-2222-2222-222222222222
q() { as "psql -h $DIR -U postgres -d $DB -qtAX -v ON_ERROR_STOP=1 $*"; }
file() { q "-f $DIR/$1" >/dev/null 2>&1; }
sql() { printf '%s\n' "$1" > "$DIR/q.sql"; chmod a+r "$DIR/q.sql"; q "-f $DIR/q.sql" 2>/dev/null; }
asuser() { sql "set role authenticated; set app.uid='$1'; $2"; }
check() { if [ "$2" = "$3" ]; then echo "  PASS  $1"; PASS=$((PASS+1)); else echo "  FAIL  $1 (expected '$3', got '$2')"; FAIL=$((FAIL+1)); fi; }
result() { if "$@" >/dev/null; then echo ok; else echo rejected; fi; }
fresh() { DB=postgres; sql "drop database if exists $1"; sql "create database $1"; DB=$1; file db/stub.sql; }
MIG=supabase/migrations/20261226000000_user_ownership.sql

fresh main
file supabase/schema.sql
sql "grant all on public.clothes, public.outfits, storage.objects to authenticated; insert into auth.users values ('$A'),('$B')"
[ -f "$DIR/$MIG" ] && file $MIG
check "saves clothing without a client user_id" "$(result asuser $A "insert into clothes(id,name) values ('aaaaaaaa-0000-0000-0000-000000000001','tee')")" ok
check "logs an outfit without a client user_id" "$(result asuser $A "insert into outfits(occasion,item_ids) values ('casual','{aaaaaaaa-0000-0000-0000-000000000001}')")" ok
check "other user sees no clothes or outfits" "$(asuser $B 'select (select count(*) from clothes)+(select count(*) from outfits)')" 0
asuser $B "update clothes set name='x'; delete from clothes; delete from outfits" >/dev/null
check "other user cannot change or delete rows" "$(sql "select string_agg(name,',') from clothes")" tee
check "cannot insert as another user" "$(result asuser $B "insert into clothes(user_id,name) values ('$A','x')")" rejected
check "cannot log another user's garment" "$(result asuser $B "insert into outfits(occasion,item_ids) values ('casual','{aaaaaaaa-0000-0000-0000-000000000001}')")" rejected
check "can upload to own folder" "$(result asuser $A "insert into storage.objects values ('wardrobe','$A/a.jpg')")" ok
check "cannot upload to another folder" "$(result asuser $B "insert into storage.objects values ('wardrobe','$A/b.jpg')")" rejected
check "cannot list another user's files" "$(asuser $B 'select count(*) from storage.objects')" 0
check "cannot move own file into another folder" "$(result asuser $A "update storage.objects set name='$B/a.jpg'")" rejected

count() { sql "select (select count(*) from clothes)||'/'||(select count(*) from outfits)"; }
BEFORE=$(count)
check "schema.sql re-runs cleanly" "$(result file supabase/schema.sql)" ok
check "re-running schema.sql keeps data" "$(count)" "$BEFORE"
if [ -f "$DIR/$MIG" ]; then
  check "migration re-runs cleanly" "$(result file $MIG)" ok
  check "rollback runs" "$(result file supabase/rollback/20261226000000_user_ownership.down.sql)" ok
  check "rollback keeps data" "$(count)" "$BEFORE"
fi

file supabase/migrations/20261228000000_ai_usage.sql
check "AI limit allows 20 a day" "$(asuser $A "select count(*) filter (where ok) from (select use_ai_quota() ok from generate_series(1,1)) x")" 1
for i in $(seq 19); do asuser $A "select use_ai_quota()" >/dev/null; done
check "AI limit blocks the 21st" "$(asuser $A "select use_ai_quota()")" f

file supabase/migrations/20261228100000_delete_account.sql
sql "insert into clothes(user_id,name) values ('$B','keep')"
asuser $A "select delete_my_account()" >/dev/null
check "account deletion removes only that user" "$(sql "select string_agg(id::text,',') from auth.users")/$(sql 'select string_agg(name,$$,$$) from clothes')" "$B/keep"

fresh legacy
sql "create table public.clothes(id bigint primary key, name text); insert into clothes values (1,'keep me')"
file supabase/schema.sql
check "old prototype table and its data survive" "$(sql 'select name from clothes')" "keep me"

echo; echo "$PASS passed, $FAIL failed"; [ $FAIL = 0 ]
