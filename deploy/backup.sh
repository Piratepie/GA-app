#!/bin/sh
# Saves the database and the uploaded files to ./backups, without a rehearsal. Copy them to another machine afterwards.
set -eu
cd "$(dirname "$0")"
umask 077
target="backups/$(date +%Y-%m-%d_%H%M%S)"
mkdir -p "$target"
docker compose exec -T postgres pg_dump -U assembly -Fc assembly >"$target/database.dump"
docker compose exec -T app tar -C /data --exclude=files/rehearsal -cf - files >"$target/files.tar"
echo "Saved $target"
