#!/usr/bin/env bash
# Validate environment configuration:
#   1. every NEXT_PUBLIC_* var referenced in frontend source is documented in
#      frontend/.env.example (catches drift between code and docs)
#   2. every deploy/environments/*.env.example has the same key set (catches
#      environments silently diverging from each other)
#   3. contract IDs committed in frontend/lib/config.ts look like valid
#      Stellar strkeys (56 chars, correct leading char)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
fail=0

echo ">> checking NEXT_PUBLIC_* usage against frontend/.env.example"
used_vars="$(grep -rhoE 'process\.env\.NEXT_PUBLIC_[A-Z0-9_]+' "$ROOT/frontend/app" "$ROOT/frontend/lib" "$ROOT/frontend/store" "$ROOT/frontend/components" 2>/dev/null \
  | sed 's/process\.env\.//' | sort -u || true)"
documented_vars="$(grep -oE '^[A-Z0-9_]+=' "$ROOT/frontend/.env.example" 2>/dev/null | sed 's/=$//' | sort -u || true)"

for v in $used_vars; do
  if ! grep -qx "$v" <<<"$documented_vars"; then
    echo "FAIL: $v is used in frontend source but not documented in frontend/.env.example" >&2
    fail=1
  fi
done

echo ">> checking deploy/environments/*.env.example key parity"
env_dir="$ROOT/deploy/environments"
if [[ -d "$env_dir" ]]; then
  ref=""
  ref_keys=""
  for f in "$env_dir"/*.env.example; do
    [[ -e "$f" ]] || continue
    keys="$(grep -oE '^[A-Z0-9_]+=' "$f" | sed 's/=$//' | sort -u)"
    if [[ -z "$ref" ]]; then
      ref="$f"
      ref_keys="$keys"
    elif [[ "$keys" != "$ref_keys" ]]; then
      echo "FAIL: $f keys differ from $ref" >&2
      diff <(echo "$ref_keys") <(echo "$keys") || true
      fail=1
    fi
  done
fi

echo ">> checking Stellar strkey shape in frontend/lib/config.ts"
if [[ -f "$ROOT/frontend/lib/config.ts" ]]; then
  ids="$(grep -oE '"[GC][A-Z2-7]{55}"' "$ROOT/frontend/lib/config.ts" | tr -d '"' || true)"
  count="$(echo -n "$ids" | grep -c . || true)"
  if [[ "$count" -eq 0 ]]; then
    echo "FAIL: no valid-shaped Stellar strkeys found in frontend/lib/config.ts" >&2
    fail=1
  fi
fi

if [[ "$fail" -ne 0 ]]; then
  echo "environment validation FAILED" >&2
  exit 1
fi
echo "environment validation OK"
