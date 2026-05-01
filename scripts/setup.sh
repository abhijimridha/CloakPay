#!/usr/bin/env bash
# Trusted setup + artifact export for the three production circuits.
#
# Runs the circuit test harness (which performs ptau + per-circuit groth16 setup
# and a full offline prove->verify E2E), then exports the *fixed* artifacts that
# everything downstream depends on:
#   - circuits/artifacts/<name>/verification_key.json   (contract init + circom2soroban)
#   - circuits/artifacts/<name>/{proof,public}.json     (sample proof for contract fixtures)
#   - frontend/public/circuits/<name>/<name>.wasm       (browser proving)
#   - frontend/public/circuits/<name>/<name>_final.zkey (browser proving)
#
# NOTE: a Groth16 trusted setup includes a random contribution, so the vk is only
# valid for the zkey produced in the SAME run. Commit these artifacts together and
# initialize the on-chain verifier from this exact verification_key.json.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CIRC="$ROOT/circuits"
BUILD="$CIRC/build"
ART="$CIRC/artifacts"
FE="$ROOT/frontend/public/circuits"
CIRCUITS=(payroll_batch withdraw disclosure)

echo ">> running circuit harness (ptau + setup + offline E2E)"
bash "$CIRC/test.sh"

for name in "${CIRCUITS[@]}"; do
  echo ">> exporting artifacts for $name"
  mkdir -p "$ART/$name" "$FE/$name"
  # verification key (small JSON) -> artifacts
  cp "$BUILD/$name/$name.vkey.json" "$ART/$name/verification_key.json"
  # sample proof/public/input from the .ok vector -> artifacts (contract + parity fixtures)
  cp "$BUILD/$name/$name.ok.proof.json"  "$ART/$name/proof.json"
  cp "$BUILD/$name/$name.ok.public.json" "$ART/$name/public.json"
  cp "$BUILD/inputs/$name.ok.json"       "$ART/$name/input.json"
  # proving artifacts -> frontend/public (browser proving)
  cp "$BUILD/$name/${name}_js/$name.wasm" "$FE/$name/$name.wasm"
  cp "$BUILD/$name/$name.zkey"            "$FE/$name/${name}_final.zkey"
  cp "$BUILD/$name/$name.vkey.json"       "$FE/$name/verification_key.json"
done

echo ">> artifacts exported:"
find "$ART" -type f | sed "s#$ROOT/#   #"
find "$FE" -type f | sed "s#$ROOT/#   #"
echo "DONE"
