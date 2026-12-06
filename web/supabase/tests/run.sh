#!/usr/bin/env bash
# Runs the database security tests on a throwaway local Postgres.
# Needs Postgres installed (initdb, pg_ctl, psql). Does not touch Supabase.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
bin="$(dirname "$(command -v initdb || ls /usr/lib/postgresql/*/bin/initdb | tail -1)")"
if [ "$(id -u)" = 0 ]; then echo "Run this as a normal user, not root." >&2; exit 1; fi
dir="$(mktemp -d)"
trap '"$bin/pg_ctl" -D "$dir/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
"$bin/initdb" -D "$dir/data" -U postgres --auth=trust >/dev/null
"$bin/pg_ctl" -D "$dir/data" -o "-k $dir -p 54329 -c listen_addresses=''" -l "$dir/log" -w start >/dev/null
run() { psql -X -q -v ON_ERROR_STOP=1 -h "$dir" -p 54329 -U postgres -d postgres "$@"; }
run -f "$here/stub-supabase.sql"
run -f "$here/../migrations/"*.sql
run -f "$here/rls_test.sql"
