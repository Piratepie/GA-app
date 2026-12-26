#!/usr/bin/env bash
# Starts compose.esn-login.yml with an image and checks everything up to the page of ESN Accounts.
# Only a person can sign in there: see docs/test-esn-login.md. Usage: scripts/esn-login-smoke.sh <image:tag>
set -euo pipefail
cd "$(dirname "$0")/.."
export APP_IMAGE=$1 ESN_USERNAME=smoke
compose() { docker compose -f compose.esn-login.yml -p ga-app-esn-login-smoke "$@"; }

finish() {
  status=$?
  [ "$status" = 0 ] || compose logs --tail 50 || true
  compose down --volumes >/dev/null 2>&1 || true
  exit "$status"
}
trap finish EXIT

check() { # check <what> <text> <what it must be>
  [ "$2" = "$3" ] || { echo "FAIL $1: $2"; exit 1; }
  echo "ok   $1"
}
status() { curl --silent --output /dev/null --write-out '%{http_code}' "$@"; }

compose up -d --wait --wait-timeout 120
api=http://localhost:3000/api/v1/auth
check "the login goes to the real ESN Accounts and back to this app" \
  "$(curl --silent --output /dev/null --write-out '%header{location}' "$api/cas/login" |
    sed 's/%3Fnonce%3D[A-Za-z0-9_-]*$/%3Fnonce%3D/')" \
  "https://accounts.esn.org/cas/login?service=http%3A%2F%2Flocalhost%3A3000%2Fapi%2Fv1%2Fauth%2Fcas%2Fcallback%3Fnonce%3D"
check "nobody can sign in without ESN Accounts" \
  "$(status -H 'Content-Type: application/json' -d '{"userId":"admin"}' "$api/dev/login")" 404
check "there are no example accounts" \
  "$(compose exec -T postgres psql -U assembly -tAc 'SELECT count(*) FROM users')" 0
check "only this computer can open the app" "$(compose port app 3000)" "127.0.0.1:3000"
