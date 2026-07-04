#!/usr/bin/env bash
# Seed a fresh, ready-to-demo state on testnet:
#   reset (fresh vault) -> mint USDC to employer -> fund 600 -> deposit batch.
# Leaves the batch *claimable* (no withdraw), so a live demo can run claim + audit.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NET="${NETWORK:-testnet}"
SRC="${IDENTITY:-cloakpay}"
C2S="$ROOT/tools/circom2soroban/target/release/circom2soroban"
ART="$ROOT/circuits/artifacts"

bash "$ROOT/scripts/reset.sh"

USDC="$(node -e "console.log(require('$ROOT/deployments/testnet.json').usdc_sac)")"
PAYROLL="$(node -e "console.log(require('$ROOT/deployments/testnet.json').payroll)")"
ADMIN="$(stellar keys address "$SRC")"
hexof() { "$C2S" "$1" "$ART/$2/$3.json" | awk '/Hex encoding:/{getline; print; exit}'; }
inv() { stellar contract invoke --id "$1" --source "$2" --network "$NET" -- "${@:3}"; }

echo ">> seed employer + fund vault"
stellar keys generate --global employer --network "$NET" --fund 2>/dev/null || true
EMP="$(stellar keys address employer)"
stellar tx new change-trust --source employer --line "USDC:$ADMIN" --network "$NET" >/dev/null 2>&1 || true
inv "$USDC" "$SRC" mint --to "$EMP" --amount 600 >/dev/null
inv "$PAYROLL" employer fund --from "$EMP" --amount 600 >/dev/null

echo ">> deposit batch (claimable)"
inv "$PAYROLL" "$SRC" deposit_batch \
  --proof "$(hexof proof payroll_batch proof)" \
  --public_signals "$(hexof public payroll_batch public)" >/dev/null

echo "SEED complete: vault funded 600, batch deposited and claimable."
echo "  payroll: $PAYROLL"
