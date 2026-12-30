#!/usr/bin/env bash
# Commits a folder of test results to the test-results branch, under the given path, so they can be read without
# signing in to GitHub. Usage: publish-results.sh <source folder> <destination path> <message>
set -euo pipefail
SRC="$(cd "$1" && pwd)"; DEST="$2"; MSG="$3"
WORK="$(mktemp -d)"; cd "$WORK"
git init -q; git config user.name "github-actions[bot]"; git config user.email "41898283+github-actions[bot]@users.noreply.github.com"
git remote add origin "https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}.git"
for attempt in 1 2 3 4 5; do
  if git fetch -q --depth 1 origin test-results 2>/dev/null; then git checkout -q -B test-results FETCH_HEAD; else git checkout -q --orphan test-results; git rm -rfq . 2>/dev/null || true; printf '# Test results\n\nWritten by the GitHub workflows. Newest runs are in latest/.\n' > README.md; fi
  LATEST="latest/${DEST%%/*}"; rm -rf "$DEST" "$LATEST"; mkdir -p "$DEST" "$LATEST"; cp -r "$SRC"/. "$DEST"/; cp -r "$SRC"/. "$LATEST"/
  git add -A; git commit -qm "$MSG" || exit 0
  if git push -q origin HEAD:test-results; then exit 0; fi
  sleep $((attempt * 5)); git reset -q --hard
done
exit 1
