#!/bin/sh
# Provision a ledger reader on the dedicated local Supabase database only.
set -eu

root=$(CDPATH= cd -- "$(dirname -- "$0")/../../.." && pwd)
private_dir="$root/apps/admin/supabase/.local"
container=supabase_db_eglise-dev

if [ "$(docker port "$container" 5432/tcp)" != '127.0.0.1:56422' ]; then
  printf '%s\n' 'Start the Eglise database on its loopback network before configuring the reader.' >&2
  exit 1
fi

mkdir -p "$private_dir"
chmod 700 "$private_dir"
umask 077

if [ -f "$private_dir/pg_service.conf" ] && [ -f "$private_dir/pgpass" ]; then
  chmod 600 "$private_dir/pg_service.conf" "$private_dir/pgpass"
  if env -i PATH="$PATH" PGSERVICEFILE="$private_dir/pg_service.conf" \
    psql -X -w 'service=eglise_dev' -Atqc 'select count(*) from supabase_migrations.schema_migrations' >/dev/null; then
    printf 'Existing local migration reader is working.\n'
    exit 0
  fi
  printf '%s\n' 'Existing reader credentials failed; resolve them before rerunning.' >&2
  exit 1
fi

password=$(openssl rand -hex 32)
pass_tmp="$private_dir/pgpass.tmp.$$"
service_tmp="$private_dir/pg_service.conf.tmp.$$"
trap 'rm -f "$pass_tmp" "$service_tmp"' EXIT HUP INT TERM
printf '127.0.0.1:56422:postgres:eglise_migration_reader:%s\n' "$password" > "$pass_tmp"
cat > "$service_tmp" <<SERVICE
[eglise_dev]
host=127.0.0.1
hostaddr=127.0.0.1
port=56422
dbname=postgres
user=eglise_migration_reader
passfile=$private_dir/pgpass
SERVICE

# Provision inside the project's container. Another checkout may already use
# this reader, so CREATE ROLE must fail if the name is taken.
docker exec -i "$container" psql -X -w -U postgres -d postgres -v ON_ERROR_STOP=1 <<SQL
BEGIN;
CREATE ROLE eglise_migration_reader LOGIN PASSWORD '$password';
ALTER ROLE eglise_migration_reader SET default_transaction_read_only = on;
GRANT USAGE ON SCHEMA supabase_migrations TO eglise_migration_reader;
GRANT SELECT ON supabase_migrations.schema_migrations TO eglise_migration_reader;
COMMIT;
SQL
mv "$pass_tmp" "$private_dir/pgpass"
mv "$service_tmp" "$private_dir/pg_service.conf"
printf 'Local migration reader configured in %s\n' "$private_dir"
