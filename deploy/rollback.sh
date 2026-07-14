#!/usr/bin/env bash
# Local rollback: restore frontend/lib/config.ts to point at the contract IDs
# recorded in a previously saved deployments/<network>.json snapshot.
#
# Usage:
#   ./deploy/rollback.sh <path-to-saved-deployments.json>
#
# This does NOT undo on-chain state (Soroban contracts are immutable once
# deployed) — it only repoints the frontend. If on-chain state itself is
# broken, deploy a fresh vault instead (`make reset`). See deploy/README.md.
set -euo pipefail

SNAPSHOT="${1:?usage: deploy/rollback.sh <path-to-saved-deployments.json>}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CFG="$ROOT/frontend/lib/config.ts"

[[ -f "$SNAPSHOT" ]] || { echo "error: snapshot not found: $SNAPSHOT" >&2; exit 1; }

PAYROLL="$(node -e "console.log(require('$SNAPSHOT').payroll)")"
USDC="$(node -e "console.log(require('$SNAPSHOT').usdc_sac)")"

sed -i.bak "s/payroll: \"C[A-Z0-9]*\"/payroll: \"$PAYROLL\"/" "$CFG"
sed -i.bak "s/usdcSac: \"C[A-Z0-9]*\"/usdcSac: \"$USDC\"/" "$CFG"
rm -f "$CFG.bak"

echo ">> rolled back frontend/lib/config.ts -> payroll=$PAYROLL usdcSac=$USDC"
echo ">> review the diff, then commit if this is the intended state"
