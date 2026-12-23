#!/usr/bin/env bash
# The checks that have to pass before a pull request. Also works on a fresh clone.
#
#   scripts/check.sh          about a minute: lint, types, boundaries and unit tests
#   scripts/check.sh --all    also the tests that need a database (about 6 minutes more); CI runs this
#
# The browser tests are in scripts/e2e.sh.
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/prepare.sh

case "${1:-}" in
  '') pnpm check:fast ;;
  --all) pnpm check ;;
  *) echo "Unknown option: $1" >&2; exit 1 ;;
esac
