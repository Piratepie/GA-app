#!/usr/bin/env bash
# Starts the online demo. A Codespace runs this each time somebody opens it; see docs/online-demo.md.
#   --no-follow   stop when the demo is ready (for tests)
set -euo pipefail
cd "$(dirname "$0")"

if [[ -n "${CODESPACE_NAME:-}" ]]; then
  APP_ORIGIN="https://$CODESPACE_NAME-3000.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
fi
export APP_ORIGIN="${APP_ORIGIN:-http://localhost:3000}"

log=$(mktemp)
fail() {
  tail -n 30 "$log"
  echo
  echo "The demo did not start. Close this browser tab and use the button again."
  echo "If that does not help, tell us with the lines above:"
  echo "https://github.com/Piratepie/GA-app/discussions"
  exit 1
}
step() {
  echo "  $1"
  shift
  "$@" >>"$log" 2>&1 || fail
}
docker_runs() {
  for _ in $(seq 1 60); do
    docker info && return
    sleep 1
  done
  return 1
}

echo
echo "Starting the demo. The first time this takes a few minutes. You do not have to do anything."
step "Preparing..." docker_runs
step "Downloading the app..." docker compose pull --policy missing
step "Starting the app..." docker compose up --detach --wait app fake-accounts mailpit
step "Adding made-up people and a made-up assembly..." docker compose exec -T app node /demo/sample-data.mjs
step "Opening the door..." docker compose up --detach --wait proxy

cat <<TEXT

The demo is ready. If it did not open by itself, hold Ctrl (Mac: Cmd) and click this address:

  $APP_ORIGIN

  1. Choose "Sign in with ESN Accounts". You get a fake version without passwords.
  2. Choose Ada Admin, who can do everything.

E-mails that the app sends:  $APP_ORIGIN/mail/

TEXT
[[ "${1:-}" == --no-follow ]] && exit

echo "Keep this tab open. A dot appears here for everything you change in the demo."
docker compose logs --follow --no-log-prefix --since 0s proxy | while read -r _; do printf .; done
