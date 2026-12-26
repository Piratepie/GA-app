#!/usr/bin/env bash
# Starts the online demo with an image and checks what only goes wrong in a GitHub Codespace, where
# the app has another address than localhost. Usage: scripts/demo-smoke.sh <image:tag>
set -euo pipefail
cd "$(dirname "$0")/.."
export DEMO_IMAGE=$1 CODESPACE_NAME=smoke GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN=app.github.dev
app=https://smoke-3000.app.github.dev

finish() {
  status=$?
  export APP_ORIGIN=$app
  [ "$status" = 0 ] || docker compose -f .devcontainer/demo/compose.yml logs --tail 50 || true
  docker compose -f .devcontainer/demo/compose.yml down --volumes >/dev/null 2>&1 || true
  exit "$status"
}
trap finish EXIT

.devcontainer/demo/start.sh --no-follow

fetch() { curl --silent --show-error --fail "$@"; }
location() { fetch --output /dev/null --write-out '%header{location}' "$@"; }
check() { # check <what> <text> <pattern it must contain>
  [[ "$2" == *"$3"* ]] || { echo "FAIL $1: $2"; exit 1; }
  echo "ok   $1"
}

# Sign in the way a browser does, except that curl goes to localhost instead of to GitHub
headers=$(fetch --output /dev/null --dump-header - http://localhost:3000/api/v1/auth/cas/login)
to_accounts=$(grep -i '^location:' <<<"$headers" | tr -d '\r' | cut -d ' ' -f 2)
started=$(grep -o '__Host-ga_return_to=[^;]*' <<<"$headers" || true)
check "sign-in stays on the address of the demo" "$to_accounts" "/login?service=https%3A%2F%2Fsmoke-3000"
back=$(location "http://localhost:3000$to_accounts&user=admin")
check "the fake ESN Accounts sends people back" "$back" "$app/api/v1/auth/cas/callback?nonce="
session=$(fetch --output /dev/null --dump-header - --header "Cookie: $started" \
  "${back/$app/http://localhost:3000}" | grep -o '__Host-ga_session=[^;]*' || true)
check "somebody can sign in" "$session" "ga_session="

change() { # change <origin>
  curl --silent --output /dev/null --write-out '%{http_code}' --request POST --header "Origin: $1" \
    --header "Cookie: $session" http://localhost:3000/api/v1/auth/logout
}
check "a change from another website is refused" "$(change https://example.org)" 403
check "a change through the port forwarding of GitHub works" "$(change http://localhost:3000)" 204
check "the made-up assembly is there" \
  "$(fetch http://localhost:3000/api/v1/configurations/public)" "Assembly app (demo)"
check "the mailbox opens" "$(fetch http://localhost:3000/mail/)" "Mailpit"
