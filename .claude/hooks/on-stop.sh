#!/bin/bash
# Runs the quick checks when Claude Code wants to stop, and sends it back when they fail.
# Exit code 0 lets Claude stop, 2 sends it back with what is on stderr.

# Only in a cloud session: on your own computer a hook runs outside the sandbox
[ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0
cd "$CLAUDE_PROJECT_DIR" || exit 2

# Nothing changed since main, for example after only answering a question
if [ -z "$(git status --porcelain)" ] && git diff --quiet origin/main...HEAD 2>/dev/null; then
  exit 0
fi

if bash scripts/check.sh > /tmp/check.log 2>&1 < /dev/null; then
  rm -f /tmp/check.tries
  exit 0
fi

# Still failing after three tries, so let Claude stop
echo try >> /tmp/check.tries
if [ "$(wc -l < /tmp/check.tries)" -gt 3 ]; then
  rm -f /tmp/check.tries
  echo '{"systemMessage": "scripts/check.sh is still failing after three tries"}'
  exit 0
fi

echo "scripts/check.sh failed:" >&2
tail -n 80 /tmp/check.log | tail -c 8000 >&2
echo "If a check is wrong or you can't reach something, don't work around it. Say what's blocking you." >&2
echo "Checks failed"
exit 2
