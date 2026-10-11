#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

patterns=(
  'sk-[A-Za-z0-9_-]{20,}'
  'AIza[0-9A-Za-z_-]{20,}'
  'ghp_[0-9A-Za-z_]{20,}'
  'github_pat_[0-9A-Za-z_]+'
  'xox[baprs]-[0-9A-Za-z-]+'
  'BEGIN (RSA|OPENSSH|PRIVATE) KEY'
)

scan_pattern() {
  local pattern="$1"
  if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    git grep -l -E "$pattern" -- . ':!docs/RELEASE_CHECKLIST.md' ':!scripts/security-scan.sh'
  else
    grep -R -l -E -I \
      --exclude='RELEASE_CHECKLIST.md' \
      --exclude='security-scan.sh' \
      --exclude-dir='.git' \
      --exclude-dir='node_modules' \
      --exclude-dir='.next' \
      "$pattern" .
  fi
}

for pattern in "${patterns[@]}"; do
  if scan_pattern "$pattern"; then
    echo "Potential secret matched pattern: $pattern" >&2
    exit 1
  fi
done

if scan_pattern '/Users/|/private/var/'; then
  echo "Potential local private path found." >&2
  exit 1
fi

echo "security scan ok"
