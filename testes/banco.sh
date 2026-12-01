#!/usr/bin/env bash
# Sobe um Postgres temporário, aplica o schema e testa as regras como o papel "anon".
set -e
AQUI="$(cd "$(dirname "$0")/.." && pwd)"
BIN=/usr/lib/postgresql/16/bin
D=/tmp/pgnuvi
runuser -u postgres -- $BIN/pg_ctl -D $D/dados -m fast stop >/dev/null 2>&1 || true
rm -rf $D; mkdir -p $D; chown postgres $D
runuser -u postgres -- $BIN/initdb -D $D/dados -A trust -E UTF8 >/dev/null
runuser -u postgres -- $BIN/pg_ctl -D $D/dados -o "-p 55432 -k $D" -l $D/log start >/dev/null
export PGHOST=$D PGPORT=55432 PGUSER=postgres
psql -qc "create database nuvi" postgres
psql -qd nuvi -c "create role anon nologin; create role authenticated nologin; grant usage on schema public to anon, authenticated;"
cp "$AQUI/banco/schema.sql" $D/schema.sql; chmod 644 $D/schema.sql
psql -qd nuvi -v ON_ERROR_STOP=1 -f $D/schema.sql
psql -qd nuvi -v ON_ERROR_STOP=1 -c "select nuvi.definir_palavras('nuvem','painel-de-teste-2026')"
