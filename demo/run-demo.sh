#!/usr/bin/env bash
# The three-minute demo, live on Concordium testnet. Run `pnpm quickstart` once first.
#   pnpm demo              stops before each scene: press Enter
#   pnpm demo --auto       runs straight through
#   pnpm demo --revoke     ends by revoking scout for good; `pnpm quickstart` registers it again
set -euo pipefail
cd "$(dirname "$0")/.."

auto=0 revoke=0
for arg in "$@"; do
  case "$arg" in
    --auto) auto=1 ;;
    --revoke) revoke=1 ;;
    --) ;;
    *) echo "unknown option $arg" >&2; exit 2 ;;
  esac
done

[ -f demo/.keys/scout-guard.json ] || { echo "not set up yet: run pnpm quickstart" >&2; exit 1; }
for port in 4021 4022 4023; do
  if (exec 3<>"/dev/tcp/127.0.0.1/$port") 2>/dev/null; then echo "port $port is in use; stop what is on it first" >&2; exit 1; fi
done
[ -d apps/console/.next ] || pnpm --filter @livery/console build >/dev/null
mkdir -p demo/out

pids=() paused=0
cleanup() {
  [ "$paused" = 0 ] || echo "scout may still be paused: pnpm --filter @livery/demo owner resume" >&2
  kill ${pids[@]+"${pids[@]}"} 2>/dev/null || true
}
trap cleanup EXIT

script() { (cd demo && node --import tsx "$@"); }
up() { curl -s -o /dev/null --retry 90 --retry-delay 1 --retry-connrefused --max-time 120 "$@"; }

started=$(date +%s)
scene() {
  echo
  echo "━━ $1  [$(($(date +%s) - started))s]"
  [ -n "${2:-}" ] && echo "   $2"
  if [ "$auto" = 0 ]; then read -r -p "   (Enter) " _; fi
}

# expect "<text the output must contain>" command...
expect() {
  local wanted=$1 out
  shift
  out=$("$@" 2>&1) || true
  sed '/^$/d' <<<"$out"
  grep -q -- "$wanted" <<<"$out" || { echo "✗ expected to see: $wanted" >&2; exit 1; }
}

# The seller reports what it put on chain in its own log, a little after answering.
filed() {
  for _ in $(seq 90); do
    if grep -q -- "$1" demo/out/datadesk.log; then grep -A1 -- "$1" demo/out/datadesk.log | tail -2; return; fi
    sleep 1
  done
  echo "✗ the seller never reported: $1 (see demo/out/datadesk.log)" >&2
  exit 1
}

echo "Starting the guard, the seller (datadesk) and the owner's console..."
(cd demo && exec node --import tsx guard.ts) >demo/out/guard.log 2>&1 &
pids+=($!)
(cd demo && exec node --import tsx datadesk.ts) >demo/out/datadesk.log 2>&1 &
pids+=($!)
(cd apps/console && exec node node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 4023) >demo/out/console.log 2>&1 &
pids+=($!)
up -X POST http://127.0.0.1:4022/cosign
up http://127.0.0.1:4021/admin/receipts
up http://127.0.0.1:4023/
echo "Console: http://127.0.0.1:4023"
started=$(date +%s)

scene "1. scout buys a market brief" "Its badge, its owner's limits, two signatures, 0.10 test CCD."
expect '^200' script scout.ts

scene "2. scout asks for the 2 CCD report" "The owner allows 0.50 a call. The seller puts the breach on chain."
expect 'MANDATE_EXCEEDED' script scout.ts report
filed "incident filed (automatically)"

scene "3. mallory shows up wearing scout's badge" "A real user with a real key, but not scout's. The contract checks the proof itself."
expect 'BADGE_MISMATCH' script mallory.ts
filed "proved impersonation"

scene "4. a thief steals scout's wallet key" "One key of two: the chain and the guard both say no."
expect 'the guard refused' script thief.ts

scene "5. the owner pauses scout, then resumes it" "Sponsored: the owner pays no fee."
# Anchoring takes a while on testnet, so the seller starts on scene 6 now.
curl -s -f -m 120 -X POST http://127.0.0.1:4021/admin/anchor >/dev/null &
anchoring=$!
paused=1
expect 'scout paused' script owner.ts pause
expect 'PAUSED' script scout.ts
expect 'scout resumed' script owner.ts resume
paused=0

scene "6. nobody can quietly rewrite the record" "The seller anchors its receipts; anyone can check one against the chain."
wait "$anchoring" || { echo "✗ anchoring failed (see demo/out/datadesk.log)" >&2; exit 1; }
receipt=$(curl -s -f http://127.0.0.1:4021/admin/receipts | node -e 'let s="";process.stdin.on("data",c=>s+=c).on("end",()=>console.log(JSON.parse(s).find(r=>r.verdict==="ALLOW"&&r.batch!==null).id))')
expect 'VERIFIED' script verify-receipt.ts "$receipt"

scene "7. what the owner sees"
expect '#' script owner.ts incidents

if [ "$revoke" = 1 ]; then
  scene "8. recall: the owner revokes scout" "Permanent. Its very next request fails."
  expect 'scout revoked' script owner.ts revoke --yes
  expect 'REVOKED' script scout.ts
fi

echo
echo "Every agent answers to someone.  [$(($(date +%s) - started))s]"
if [ "$auto" = 0 ]; then read -r -p "(Enter to stop the services) " _; fi
