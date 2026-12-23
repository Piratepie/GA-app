#!/bin/sh
# Saves the database and the uploaded files to ./backups, without a rehearsal. Copy them to another machine afterwards.
# Then deletes backups older than BACKUP_DAYS in .env (30 without it), but never the newest three.
set -eu
cd "$(dirname "$0")"
umask 077
days=$(sed -n "s/^BACKUP_DAYS=['\"]\{0,1\}\([0-9]\{1,4\}\)['\"]\{0,1\}\$/\1/p" .env | tail -n 1)
target="backups/$(date +%Y-%m-%d_%H%M%S)"

# A backup gets its name when it is complete, so that a failed one never counts as one of the three
mkdir -p "$target.part"
docker compose exec -T postgres pg_dump -U assembly -Fc assembly >"$target.part/database.dump"
docker compose exec -T app tar -C /data --exclude=files/rehearsal -cf - files >"$target.part/files.tar"
mv "$target.part" "$target"
echo "Saved $target"

# Old backups still hold the personal data that the app has deleted since
oldest=$(date -d "@$(($(date +%s) - ${days:-30} * 86400))" +%Y%m%d%H%M%S)
name='[0-9]{4}-[0-9]{2}-[0-9]{2}_[0-9]{6}'
{
  ls backups | grep -E "^$name\$" | sort | head -n -3
  ls backups | grep -E "^$name\.part\$" || true
} | while IFS= read -r backup; do
  if [ "$(printf '%s' "$backup" | tr -cd 0-9)" -lt "$oldest" ]; then
    rm -r "backups/$backup"
    echo "Deleted backups/$backup, older than ${days:-30} days"
  fi
done
