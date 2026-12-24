#!/usr/bin/env bash
# One-time hook installation: point git at the versioned .githooks/ dir
# so the pre-commit hook (and any future hooks) run for every commit
# without each contributor having to copy files into .git/hooks/.
#
# Run from repo root: `bash .githooks/install.sh`
# Idempotent — safe to re-run.

set -e

cd "$(dirname "$0")/.."

git config core.hooksPath .githooks
chmod +x .githooks/pre-commit .githooks/pre-push 2>/dev/null || true

echo "[githooks] core.hooksPath -> .githooks"
echo "[githooks] pre-commit hook will now run \`npm run preflight\` on every commit"
echo "[githooks] pre-push hook blocks a push to main unless npm run verify-deploy passes on it"
echo "[githooks] to bypass in an emergency:  --no-verify"
