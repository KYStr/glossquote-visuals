#!/bin/bash
set -euo pipefail
umask 077
cd /var/backups/gqsystems
test "$(pwd -P)" = "/var/backups/gqsystems"
export PGHOST=/var/run/postgresql PGDATABASE=gqsystems PGOPTIONS='-c statement_timeout=180000'
name="gqsystems-$(TZ=Asia/Taipei date +%F-%H%M%S).dump"
tmp=$(mktemp ./incomplete.XXXXXXXX)
trap 'rm -f -- "$tmp"' EXIT
pg_dump -Fc --no-owner --no-acl --exclude-table-data=gq_sessions --exclude-table-data=demos --file="$tmp"
pg_restore -l "$tmp" | grep 'TABLE DATA public gq_teams' > /dev/null
mv -T -- "$tmp" "$name"
sha256sum "$name" > "$name.sha256"
find /var/backups/gqsystems -maxdepth 1 -type f \( -name 'gqsystems-????-??-??-??????.dump' -o -name 'gqsystems-????-??-??-??????.dump.sha256' \) -mmin +10080 -delete
