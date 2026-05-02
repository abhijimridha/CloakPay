#!/usr/bin/env bash
# Install the circom binary (pinned version, matches circuits/*.sh comments).
# Intended for CI runners; caches the built binary at $CARGO_HOME/bin via the
# actions/cache step in ci-circuits.yml so this only compiles on a cache miss.
set -euo pipefail

CIRCOM_VERSION="${CIRCOM_VERSION:-v2.1.9}"

if command -v circom >/dev/null 2>&1 && [[ "$(circom --version 2>&1)" == *"${CIRCOM_VERSION#v}"* ]]; then
  echo ">> circom ${CIRCOM_VERSION} already installed"
  exit 0
fi

echo ">> installing circom ${CIRCOM_VERSION}"
cargo install --git https://github.com/iden3/circom.git --tag "$CIRCOM_VERSION" circom
