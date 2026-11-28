#!/usr/bin/env bash
# Runs the database tests against a throwaway local Postgres (no Docker / Supabase CLI needed).
# Usage: scripts/test-db.sh   (needs Postgres 15+ binaries; set PG_BIN if they're not on PATH)
set -euo pipefail
PG_BIN="${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
DIR="$(mktemp -d)"
PORT="${PGPORT_TEST:-54329}"
RUN_AS=()
if [ "$(id -u)" = "0" ]; then chown -R postgres "$DIR"; RUN_AS=(sudo -u postgres); command -v sudo >/dev/null || RUN_AS=(su postgres -s /bin/bash -c); fi
run() { if [ "${RUN_AS[0]:-}" = "su" ]; then su postgres -s /bin/bash -c "$*"; elif [ ${#RUN_AS[@]} -gt 0 ]; then "${RUN_AS[@]}" "$@"; else "$@"; fi; }
run "$PG_BIN/initdb" -D "$DIR/data" -U postgres -A trust >/dev/null
run "$PG_BIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR" -l "$DIR/log" -w start >/dev/null
trap 'run "$PG_BIN/pg_ctl" -D "$DIR/data" -m immediate stop >/dev/null; rm -rf "$DIR"' EXIT
export DATABASE_URL="postgres://postgres@127.0.0.1:$PORT/postgres"
psql -q -v ON_ERROR_STOP=1 "$DATABASE_URL" -f tests/db/supabase-stub.sql
for f in supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 "$DATABASE_URL" -f "$f"; done
npx jest --selectProjects db --runInBand "$@"
