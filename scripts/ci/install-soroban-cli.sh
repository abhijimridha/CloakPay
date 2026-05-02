#!/usr/bin/env bash
# Install the `stellar` CLI (formerly `soroban-cli`) used for contract builds
# and deploys. Pinned to a major version; cached in CD workflows via
# actions/cache keyed on this version string.
set -euo pipefail

STELLAR_CLI_VERSION="${STELLAR_CLI_VERSION:-23}"

if command -v stellar >/dev/null 2>&1; then
  installed="$(stellar --version | head -1 | grep -oE '[0-9]+' | head -1)"
  if [[ "$installed" == "$STELLAR_CLI_VERSION" ]]; then
    echo ">> stellar CLI major v${STELLAR_CLI_VERSION} already installed"
    exit 0
  fi
fi

echo ">> installing stellar-cli ^${STELLAR_CLI_VERSION}"
cargo install --locked "stellar-cli@^${STELLAR_CLI_VERSION}"
