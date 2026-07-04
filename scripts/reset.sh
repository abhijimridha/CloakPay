#!/usr/bin/env bash
# Reset the demo: deploy a fresh payroll vault (empty state — no commitments,
# no spent nullifiers) and sync the frontend config to the new contract id.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
bash "$ROOT/scripts/deploy.sh"

PAYROLL="$(node -e "console.log(require('$ROOT/deployments/testnet.json').payroll)")"
USDC="$(node -e "console.log(require('$ROOT/deployments/testnet.json').usdc_sac)")"
CFG="$ROOT/frontend/lib/config.ts"
sed -i '' "s/payroll: \"C[A-Z0-9]*\"/payroll: \"$PAYROLL\"/" "$CFG"
sed -i '' "s/usdcSac: \"C[A-Z0-9]*\"/usdcSac: \"$USDC\"/" "$CFG"
echo ">> frontend/lib/config.ts synced (payroll=$PAYROLL)"
echo "RESET: fresh empty vault deployed."
