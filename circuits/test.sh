#!/usr/bin/env bash
# Circuit test harness: compile -> groth16 setup -> prove/verify positive vectors,
# and assert negative vectors FAIL witness generation. A negative that succeeds
# means the circuit is under-constrained (a bug) and the run exits non-zero.
#
# The CASES at the bottom grow as each circuit lands (C3..C6); C7 wires the full
# offline E2E for the three production circuits.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export PATH="$HOME/.cargo/bin:$HERE/node_modules/.bin:$PATH"
BUILD="$HERE/build"
POT="$BUILD/pot/pot_final.ptau"
PTAU_POWER="${PTAU_POWER:-12}"  # largest circuit (payroll_batch) ~2863 constraints < 2^12

for bin in circom snarkjs node; do
  command -v "$bin" >/dev/null 2>&1 || { echo "error: '$bin' not found on PATH" >&2; exit 127; }
done

rand_entropy() { openssl rand -hex 32 2>/dev/null || echo "cloakpay$$$(date +%s 2>/dev/null || echo 0)"; }

ensure_ptau() {
  [[ -f "$POT" ]] && return 0
  echo ">> generating powers-of-tau bls12381 (2^$PTAU_POWER), one-time"
  mkdir -p "$BUILD/pot"
  ( cd "$BUILD/pot"
    snarkjs powersoftau new bls12381 "$PTAU_POWER" pot_0.ptau -v >/dev/null
    snarkjs powersoftau contribute pot_0.ptau pot_1.ptau --name="cloakpay" -e="$(rand_entropy)" -v >/dev/null
    snarkjs powersoftau prepare phase2 pot_1.ptau "$POT" -v >/dev/null )
}

# compile <name> <source-rel-path>  (BLS12-381)
compile_circuit() {
  local name="$1" src="$HERE/$2" out="$BUILD/$1"
  mkdir -p "$out"
  circom "$src" --r1cs --wasm --sym --prime bls12381 -l "$HERE/node_modules" -o "$out" >/dev/null
}

# compile_and_setup <name> <source-rel-path>
compile_and_setup() {
  local name="$1" src="$HERE/$2" out="$BUILD/$1"
  echo ">> setup $name"
  compile_circuit "$name" "$2"
  snarkjs groth16 setup "$out/$name.r1cs" "$POT" "$out/${name}_0.zkey" >/dev/null
  snarkjs zkey contribute "$out/${name}_0.zkey" "$out/${name}.zkey" --name="c1" -e="$(rand_entropy)" >/dev/null
  snarkjs zkey export verificationkey "$out/${name}.zkey" "$out/${name}.vkey.json" >/dev/null
}

# prove_verify <name> <input-basename>   (asserts proof VERIFIES)
prove_verify() {
  local name="$1" base="$2" out="$BUILD/$1" js="$BUILD/$1/${1}_js"
  node "$js/generate_witness.js" "$js/$name.wasm" "$BUILD/inputs/$base.json" "$out/$base.wtns" >/dev/null
  snarkjs groth16 prove "$out/${name}.zkey" "$out/$base.wtns" "$out/$base.proof.json" "$out/$base.public.json" >/dev/null
  if snarkjs groth16 verify "$out/${name}.vkey.json" "$out/$base.public.json" "$out/$base.proof.json" >/dev/null 2>&1; then
    echo "  PASS verify       : $name <- $base"
  else
    echo "  FAIL verify       : $name <- $base"; exit 1
  fi
}

# expect_witness_fail <name> <input-basename>  (asserts witness gen FAILS)
expect_witness_fail() {
  local name="$1" base="$2" js="$BUILD/$1/${1}_js"
  if node "$js/generate_witness.js" "$js/$name.wasm" "$BUILD/inputs/$base.json" "/tmp/_cloakpay_bad.wtns" >/dev/null 2>&1; then
    echo "  FAIL (under-constrained!): expected witness failure: $name <- $base"; exit 1
  else
    echo "  PASS witness-fail : $name <- $base"
  fi
}

# ---------------------------------------------------------------------------
echo ">> building poseidon2 helper (for JS fixture hashing)"
compile_circuit poseidon2 test/poseidon2.circom

echo ">> generating fixtures"
node "$HERE/test/gen.mjs"
ensure_ptau

# === C3: commitment + range gadgets ========================================
compile_and_setup commitment_test test/commitment_test.circom
compile_and_setup range_test      test/range_test.circom

prove_verify       commitment_test commitment_test.ok
prove_verify       range_test      range_test.ok
expect_witness_fail range_test     range_test.bad_overflow

# === C4: payroll_batch (conservation + range + commitments + root) =========
compile_and_setup  payroll_batch payroll_batch.circom
prove_verify        payroll_batch payroll_batch.ok
expect_witness_fail payroll_batch payroll_batch.bad_conservation
expect_witness_fail payroll_batch payroll_batch.bad_range

# === C5: withdraw (merkle membership + nullifier) ==========================
compile_and_setup  withdraw withdraw.circom
prove_verify        withdraw withdraw.ok
expect_witness_fail withdraw withdraw.bad_sk
expect_witness_fail withdraw withdraw.bad_path

# === C6: disclosure — MOAT (selective total) ===============================
compile_and_setup  disclosure disclosure.circom
prove_verify        disclosure disclosure.ok
expect_witness_fail disclosure disclosure.bad_total

echo "ALL CIRCUIT TESTS PASSED"
