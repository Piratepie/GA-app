# shellcheck shell=bash
# Gets a fresh machine ready for the other scripts. Does nothing where all is in place.
# Load it from the root of the repository, because it can change PATH:  . scripts/prepare.sh

# Cloud sessions of Claude Code come with an older Node.js
if [ "$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)" -lt 24 ]; then
  node_home="$HOME/.cache/ga-app-node"
  [ -x "$node_home/node_modules/node/bin/node" ] || npm install --silent --prefix "$node_home" node@24
  export PATH="$node_home/node_modules/node/bin:$PATH"
fi
command -v pnpm >/dev/null || npm install --silent --global pnpm@10

# Docker is installed there, but not started. Elsewhere, starting it is up to you.
if [ "${CLAUDE_CODE_REMOTE:-}" = true ] && ! docker info >/dev/null 2>&1; then
  nohup dockerd >/tmp/dockerd.log 2>&1 &
  for _ in $(seq 1 30); do
    docker info >/dev/null 2>&1 && break
    sleep 1
  done
fi

pnpm install --frozen-lockfile --prefer-offline

# The browser that is already there; Playwright would look for its own version
if [ -z "${PLAYWRIGHT_CHROME_PATH:-}" ] && [ -x /opt/pw-browsers/chromium ]; then
  export PLAYWRIGHT_CHROME_PATH=/opt/pw-browsers/chromium
fi
