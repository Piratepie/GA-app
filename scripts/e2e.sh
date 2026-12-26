#!/usr/bin/env bash
# Builds the app, starts it the way production does (one process serving API + SPA)
# and runs the opaque-box E2E suite against it.
#
#   scripts/e2e.sh                     every test
#   scripts/e2e.sh --grep @m2          any Playwright arguments
#   SKIP_BUILD=1 scripts/e2e.sh ...    reuse the previous build
#   scripts/e2e.sh --serve             no tests: keep the app running to try it yourself
set -euo pipefail
cd "$(dirname "$0")/.."

export DATABASE_URL="${DATABASE_URL:-postgresql://assembly:assembly@localhost:5432/assembly}"
export SESSION_SECRET="${SESSION_SECRET:-dev-session-secret-change-me-at-least-32-chars}"
export STATS_HMAC_SECRET="${STATS_HMAC_SECRET:-dev-stats-hmac-secret-change-me-at-least-32-chars}"
export CAS_URL="${CAS_URL:-http://localhost:8080}"
export OAUTH_URL="${OAUTH_URL:-$CAS_URL/oauth}" OAUTH_CLIENT_ID=practice-client OAUTH_CLIENT_SECRET=practice-secret
export GOOGLE_CALENDAR_URL="${GOOGLE_CALENDAR_URL:-$CAS_URL}"
export APP_ORIGIN="${APP_ORIGIN:-http://localhost:3000}"
export AUTH_PROVIDER=dev DEV_AUTH_ENABLED=true BOOTSTRAP_ADMIN=admin
export STATIC_WEB_DIR="$PWD/apps/web/dist"
export STORAGE_LOCAL_DIR="${STORAGE_LOCAL_DIR:-$PWD/.tmp/e2e-files}"
export E2E_APP_LOG_PATH="$PWD/.tmp/e2e-app.log"
mkdir -p .tmp

docker compose -f compose.dev.yml up -d --wait
if [[ -z "${SKIP_BUILD:-}" ]]; then
  pnpm db:generate
  pnpm build
fi
pnpm db:migrate
pnpm db:seed

node apps/api/dist/index.js >"$E2E_APP_LOG_PATH" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
for _ in $(seq 1 60); do
  curl -fsS http://localhost:3000/health >/dev/null 2>&1 && break
  kill -0 "$server" 2>/dev/null || { cat "$E2E_APP_LOG_PATH"; exit 1; }
  sleep 0.5
done

if [[ "${1:-}" == --serve ]]; then
  echo "Ready: http://localhost:3000"
  wait "$server"
  exit
fi

pnpm --filter e2e exec playwright test "$@"
