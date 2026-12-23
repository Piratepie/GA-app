#!/bin/sh
# Starts a built image with the files in deploy/, as on a server, and checks that it works.
# Usage: scripts/image-smoke.sh <image:tag>
set -eu
image=$1
work=$(mktemp -d)
cp "$(dirname "$0")"/../deploy/* "$work/"
cd "$work"

# Answers for setup.sh: domain, administrator, organisation, contact address, SMTP server, port, username, password, sender
printf '%s\n' localhost admin "Students' Network" contact@example.org smtp.example.org 587 user 'pa$$ #word' '' | ./setup.sh
{
  echo "APP_IMAGE=${image%:*}"
  echo "APP_VERSION=${image##*:}"
  echo "COMPOSE_PROJECT_NAME=ga-app-smoke"
} >>.env

# Ports 80 and 443 can be taken on the machine that tests, so Docker picks a free one
cat >docker-compose.override.yml <<'YAML'
services:
  caddy:
    ports: !override
      - "127.0.0.1::443"
YAML

finish() {
  status=$?
  [ "$status" = 0 ] || docker compose logs --tail 50 || true
  docker compose down --volumes >/dev/null 2>&1 || true
  rm -rf "$work"
  exit "$status"
}
trap finish EXIT

docker compose up -d --wait --wait-timeout 120
address="localhost:$(docker compose port caddy 443 | cut -d: -f2)"

get() { curl --silent --show-error --fail --insecure --retry 10 --retry-delay 1 --retry-all-errors "https://$address$1"; }
expect() { # expect <path> <text>
  if get "$1" | grep -q "$2"; then
    echo "ok   $1"
  else
    echo "FAIL $1 does not contain: $2"
    exit 1
  fi
}
expect /health '"ok"'
expect /dashboard '<div id="root">'
expect /manifest.webmanifest 'ESN Assembly'
expect /api/v1/configurations/public '"dev":false'
expect /api/v1/auth/session '"user":null'

[ "$(docker compose exec -T app id -u)" != 0 ] || { echo "FAIL the app runs as root"; exit 1; }
# A password with special characters has to arrive as it was typed
[ "$(docker compose exec -T app printenv SMTP_PASS)" = 'pa$$ #word' ] || { echo "FAIL SMTP password changed"; exit 1; }
docker compose exec -T app sh -c 'touch /data/files/test && rm /data/files/test'

./backup.sh
[ -s backups/*/database.dump ] && [ -s backups/*/files.tar ]
# Of the old backups only those go that are not among the newest three
mkdir backups/2020-01-01_030000 backups/2020-01-02_030000 backups/2020-01-03_030000
sleep 1
./backup.sh
[ ! -e backups/2020-01-01_030000 ] && [ ! -e backups/2020-01-02_030000 ] \
  && [ -d backups/2020-01-03_030000 ] || { echo "FAIL wrong old backups deleted"; exit 1; }

# The data has to survive a restart
docker compose restart app
docker compose up -d --wait --wait-timeout 120
expect /health '"ok"'
echo "The image works."
