#!/usr/bin/env bash
# Full lifecycle E2E on Stellar testnet — the protected milestone.
#   fund -> deposit_batch (proof) -> withdraw (proof) -> verify_disclosure (proof)
# Asserts vault/recipient balances and the disclosed total. Uses the real
# BLS12-381 Groth16 fixtures exported by scripts/setup.sh.
#
# Prereqs: scripts/deploy.sh has run (deployments/testnet.json present).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
NET="${NETWORK:-testnet}"
SRC="${IDENTITY:-cloakpay}"
C2S="$ROOT/tools/circom2soroban/target/release/circom2soroban"
ART="$ROOT/circuits/artifacts"
DEP="$ROOT/deployments/testnet.json"

jget() { node -e "console.log(require('$DEP').$1)"; }
USDC="$(jget usdc_sac)"; PAYROLL="$(jget payroll)"; ADMIN="$(jget admin)"
hexof() { "$C2S" "$1" "$ART/$2/$3.json" | awk '/Hex encoding:/{getline; print; exit}'; }
inv() { stellar contract invoke --id "$1" --source "$2" --network "$NET" -- "${@:3}"; }
bal() { stellar contract invoke --id "$USDC" --source "$SRC" --network "$NET" -- balance --id "$1" | tr -d '"'; }

echo ">> participants"
# employer and recipient are non-issuer accounts (issuer can't hold its own asset).
# recipient is unique per run so its starting balance is 0 (the withdraw nullifier
# is also fresh because each `make e2e` runs against a freshly deployed vault).
RID="recipient_$(date +%s)"
stellar keys generate --global employer --network "$NET" --fund 2>/dev/null || true
stellar keys generate --global "$RID"   --network "$NET" --fund 2>/dev/null || true
EMP="$(stellar keys address employer)"
RECIP="$(stellar keys address "$RID")"
echo "   admin/issuer: $ADMIN"
echo "   employer:     $EMP"
echo "   recipient:    $RECIP"

echo ">> establish USDC trustlines (classic accounts must trust the asset)"
stellar tx new change-trust --source employer  --line "USDC:$ADMIN" --network "$NET" >/dev/null
stellar tx new change-trust --source "$RID" --line "USDC:$ADMIN" --network "$NET" >/dev/null

echo ">> mint 600 USDC to employer + fund vault"
inv "$USDC" "$SRC" mint --to "$EMP" --amount 600 >/dev/null
inv "$PAYROLL" employer fund --from "$EMP" --amount 600 >/dev/null
echo "   vault balance: $(bal "$PAYROLL")"

echo ">> deposit_batch (payroll_batch proof) — records commitments + root"
inv "$PAYROLL" "$SRC" deposit_batch \
  --proof "$(hexof proof payroll_batch proof)" \
  --public_signals "$(hexof public payroll_batch public)" >/dev/null
echo "   commitment_count: $(inv "$PAYROLL" "$SRC" commitment_count)"

echo ">> withdraw (withdraw proof) — recipient claims 100"
inv "$PAYROLL" "$RID" withdraw \
  --proof "$(hexof proof withdraw proof)" \
  --public_signals "$(hexof public withdraw public)" \
  --recipient "$RECIP" >/dev/null
RB="$(bal "$RECIP")"; VB="$(bal "$PAYROLL")"
echo "   recipient balance: $RB   vault balance: $VB"

echo ">> verify_disclosure (disclosure proof) — prove total without amounts"
TOTAL="$(inv "$PAYROLL" "$SRC" verify_disclosure \
  --proof "$(hexof proof disclosure proof)" \
  --public_signals "$(hexof public disclosure public)" | tr -d '"')"
echo "   disclosed total: $TOTAL"

echo ">> assertions"
[ "$RB" = "100" ] || { echo "FAIL: recipient balance $RB != 100"; exit 1; }
[ "$VB" = "500" ] || { echo "FAIL: vault balance $VB != 500"; exit 1; }
[ "$TOTAL" = "600" ] || { echo "FAIL: disclosed total $TOTAL != 600"; exit 1; }
echo "E2E PASSED on $NET"
