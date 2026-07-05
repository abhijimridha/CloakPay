#!/usr/bin/env bash
# Compile a Circom circuit to r1cs / wasm / sym.
#
# Usage:
#   ./compile.sh <name>        # compiles <name>.circom  (default: ping)
#
# Outputs land in build/<name>/:
#   <name>.r1cs   <name>.sym   <name>_js/<name>.wasm
#
# circomlib is resolved via `-l node_modules` (run `npm install` first).
set -euo pipefail

CIRCUIT="${1:-ping}"
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC="$HERE/${CIRCUIT}.circom"
OUT="$HERE/build/${CIRCUIT}"

if [[ ! -f "$SRC" ]]; then
  echo "error: circuit source not found: $SRC" >&2
  exit 1
fi
if ! command -v circom >/dev/null 2>&1; then
  echo "error: circom not on PATH. Install with:" >&2
  echo "  cargo install --git https://github.com/iden3/circom.git --tag v2.1.9 circom" >&2
  exit 127
fi

mkdir -p "$OUT"
echo ">> compiling ${CIRCUIT}.circom -> build/${CIRCUIT}/"
circom "$SRC" \
  --r1cs --wasm --sym \
  --prime bls12381 \
  -l "$HERE/node_modules" \
  -o "$OUT"

echo ">> artifacts:"
ls -1 "$OUT" "$OUT/${CIRCUIT}_js" 2>/dev/null | sed 's/^/   /'
