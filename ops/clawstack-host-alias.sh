#!/bin/sh
set -eu
GW="$(ip route show default | awk 'NR==1 {print $3}')"
[ -n "$GW" ] || exit 1
TMP="$(mktemp)"
grep -vE '[[:space:]]windows-host([[:space:]]|$)' /etc/hosts > "$TMP" || true
printf '%s\twindows-host\n' "$GW" >> "$TMP"
cat "$TMP" > /etc/hosts
rm -f "$TMP"
