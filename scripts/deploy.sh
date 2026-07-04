#!/usr/bin/env bash
# Deploy Cloakpay to Stellar testnet:
#   1. a USDC test asset SAC (issuer = the cloakpay identity)
#   2. the payroll vault contract
#   3. init the vault with the three circuit verification keys
# Records contract IDs in deployments/testnet.json.
#
# Prereqs: `stellar` CLI, an identity `cloakpay` funded on testnet
# (stellar keys generate --global cloakpay --network testnet --fund),
# circuit artifacts exported (scripts/setup.sh), circom2soroban built.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NET="${NETWORK:-testnet}"
SRC="${IDENTITY:-cloakpay}"
WASM="$ROOT/contracts/target/wasm32v1-none/release/payroll.wasm"
C2S="$ROOT/tools/circom2soroban/target/release/circom2soroban"
ART="$ROOT/circuits/artifacts"
OUT="$ROOT/deployments/${NET}.json"
mkdir -p "$ROOT/deployments"

vkhex() { "$C2S" vk "$ART/$1/verification_key.json" | awk '/Hex encoding:/{getline; print; exit}'; }

ADMIN="$(stellar keys address "$SRC")"
echo ">> admin/issuer: $ADMIN  (network: $NET)"

echo ">> [1/4] deploy USDC test asset SAC (idempotent)"
# Ensure the SAC is deployed (ignore "already exists"); id is deterministic.
stellar contract asset deploy --asset "USDC:$ADMIN" --source "$SRC" --network "$NET" >/dev/null 2>&1 || true
USDC_ID="$(stellar contract id asset --asset "USDC:$ADMIN" --network "$NET" | grep -oE 'C[A-Z0-9]{55}' | tail -1)"
echo "   USDC SAC: $USDC_ID"

echo ">> [2/4] build + deploy payroll"
[[ -f "$WASM" ]] || ( cd "$ROOT/contracts" && stellar contract build >/dev/null )
PAYROLL_ID="$(stellar contract deploy --wasm "$WASM" --source "$SRC" --network "$NET" 2>/dev/null | grep -oE 'C[A-Z0-9]{55}' | tail -1)"
echo "   payroll: $PAYROLL_ID"

echo ">> [3/4] init payroll with verification keys"
stellar contract invoke --id "$PAYROLL_ID" --source "$SRC" --network "$NET" -- init \
  --admin "$ADMIN" \
  --token "$USDC_ID" \
  --vk_batch "$(vkhex payroll_batch)" \
  --vk_withdraw "$(vkhex withdraw)" \
  --vk_disclosure "$(vkhex disclosure)" >/dev/null
echo "   initialized."

echo ">> [4/4] record $OUT"
cat > "$OUT" <<JSON
{
  "network": "$NET",
  "admin": "$ADMIN",
  "usdc_sac": "$USDC_ID",
  "payroll": "$PAYROLL_ID"
}
JSON
cat "$OUT"
echo "DONE"
