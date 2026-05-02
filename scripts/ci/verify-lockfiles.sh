#!/usr/bin/env bash
# Verify every dependency lockfile is present and in sync with its manifest.
# Run in CI before any install step so a stale/missing lockfile fails fast
# with a clear message instead of `npm ci` / `cargo build --locked` noise.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
fail=0

check_npm() {
  local dir="$1"
  if [[ ! -f "$dir/package-lock.json" ]]; then
    echo "FAIL: missing $dir/package-lock.json" >&2
    fail=1
    return
  fi
  echo ">> npm ci --dry-run ($dir)"
  if ! (cd "$dir" && npm ci --dry-run --no-audit --no-fund >/dev/null); then
    echo "FAIL: $dir/package-lock.json is out of sync with package.json" >&2
    fail=1
  fi
}

check_cargo() {
  local manifest="$1"
  if [[ ! -f "$(dirname "$manifest")/Cargo.lock" ]]; then
    echo "FAIL: missing Cargo.lock next to $manifest" >&2
    fail=1
    return
  fi
  echo ">> cargo check --locked --manifest-path $manifest"
  if ! cargo check --locked --manifest-path "$manifest" --quiet; then
    echo "FAIL: $manifest Cargo.lock is out of sync" >&2
    fail=1
  fi
}

check_npm "$ROOT/frontend"
check_npm "$ROOT/circuits"
check_cargo "$ROOT/contracts/Cargo.toml"
check_cargo "$ROOT/tools/circom2soroban/Cargo.toml"

if [[ "$fail" -ne 0 ]]; then
  echo "lockfile verification FAILED" >&2
  exit 1
fi
echo "lockfile verification OK"
