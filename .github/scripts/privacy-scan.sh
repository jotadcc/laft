#!/usr/bin/env bash
# Scans the working tree, every blob in full git history, and all commit/tag
# messages for personal mailbox addresses and secret patterns, and requires
# every commit author/committer to use a GitHub noreply address.
set -euo pipefail

PERSONAL_DOMAINS='gmail|googlemail|hotmail|outlook|live|msn|yahoo|ymail|icloud|me|mac|aol|proton|protonmail|pm|gmx|mail|yandex|zoho|fastmail|tutanota|tuta|hey'
PERSONAL_MAIL="[A-Za-z0-9._%+-]+@(${PERSONAL_DOMAINS})\.[A-Za-z]{2,}"
SECRETS='sk-(ant-|proj-)?[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}'
PATTERN="(${PERSONAL_MAIL}|${SECRETS})"
fail=0

echo "== working tree"
if grep -rnIiE "$PATTERN" . --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=.wrangler; then
  echo "Forbidden personal email or secret detected in working tree!"; fail=1
fi

echo "== full history blobs"
while read -r obj type; do
  [ "$type" = "blob" ] || continue
  if git cat-file blob "$obj" | grep -aIiE "$PATTERN" >/dev/null; then
    path="$(git rev-list --objects --all | awk -v o="$obj" '$1==o {print $2; exit}')"
    echo "Forbidden pattern in historical blob $obj ($path)"; fail=1
  fi
done < <(git rev-list --objects --all | awk '{print $1}' | git cat-file --batch-check='%(objectname) %(objecttype)')

echo "== commit and tag messages"
if git log --all --format='%B' | grep -inE "$PATTERN"; then
  echo "Forbidden pattern in commit messages!"; fail=1
fi
if git for-each-ref refs/tags --format='%(contents)' | grep -inE "$PATTERN"; then
  echo "Forbidden pattern in tag messages!"; fail=1
fi

echo "== author/committer identities"
if git log --all --format='%ae%n%ce' | grep -qivE '^[A-Za-z0-9._+-]+@users\.noreply\.github\.com$'; then
  git log --all --format='%h %ae | %ce' | grep -ivE '@users\.noreply\.github\.com \| .*@users\.noreply\.github\.com$' || true
  echo "Commit author/committer is not a GitHub noreply address!"; fail=1
fi

if [ "$fail" -ne 0 ]; then exit 1; fi
echo "Privacy hygiene scan passed."
