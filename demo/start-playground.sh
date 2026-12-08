#!/usr/bin/env bash
# Starts the playground. PLAYGROUND_KEYS_B64 is a base64 tar.gz of the playground's demo/.keys folder.
set -euo pipefail
cd "$(dirname "$0")/.."
[ -n "${PLAYGROUND_KEYS_B64:-}" ] || { echo "PLAYGROUND_KEYS_B64 is not set" >&2; exit 1; }
mkdir -p demo/.keys demo/out
printf '%s' "$PLAYGROUND_KEYS_B64" | base64 -d | tar -xz -C demo/.keys
export LEDGER_INDEX="${LEDGER_INDEX:-13248}"
exec node --import tsx demo/playground.ts
