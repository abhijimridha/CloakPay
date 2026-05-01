# Cloakpay — top-level build orchestration.
# Targets are no-op-safe: a phase that has not landed yet simply prints "skip".
# As each phase lands, its real commands replace the corresponding skip echo.

.DEFAULT_GOAL := help
.PHONY: help build test deploy setup-circuits fixtures e2e build-circuits \
        build-contracts build-frontend test-circuits test-contracts test-frontend clean

help: ## List available targets
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'

# ---------------------------------------------------------------------------
# Aggregate targets
# ---------------------------------------------------------------------------
build: build-circuits build-contracts build-frontend ## Build everything
test: test-circuits test-contracts test-frontend ## Test everything

deploy: ## Deploy contracts to Stellar testnet
	@if [ -f scripts/deploy.sh ]; then bash scripts/deploy.sh; \
	else echo "skip: scripts/deploy.sh not present yet (lands in C13)"; fi

setup-circuits: ## Trusted setup + export circuit artifacts
	@bash scripts/setup.sh

fixtures: ## Regenerate contract proof fixtures
	@bash scripts/gen-fixtures.sh

e2e: ## Run the full testnet lifecycle E2E (deploy first)
	@if [ -f scripts/e2e.sh ]; then bash scripts/e2e.sh; \
	else echo "skip: scripts/e2e.sh not present yet (lands in C14)"; fi

seed: ## Seed a fresh, claimable demo state on testnet
	@bash scripts/seed.sh

reset: ## Reset to a fresh empty vault on testnet
	@bash scripts/reset.sh

# ---------------------------------------------------------------------------
# Circuits
# ---------------------------------------------------------------------------
build-circuits: ## Compile circuits (circom -> r1cs/wasm)
	@if [ -f circuits/compile.sh ]; then bash circuits/compile.sh; \
	else echo "skip: circuits/compile.sh not present yet (lands in C2)"; fi

test-circuits: ## Run circuit prove/verify test vectors
	@if [ -f circuits/test.sh ]; then bash circuits/test.sh; \
	else echo "skip: circuits/test.sh not present yet (lands in C3)"; fi

# ---------------------------------------------------------------------------
# Contracts (Soroban / Rust)
# ---------------------------------------------------------------------------
build-contracts: ## Build Soroban contracts
	@if [ -f contracts/Cargo.toml ]; then cargo build --manifest-path contracts/Cargo.toml; \
	else echo "skip: contracts/Cargo.toml not present yet (lands in C8)"; fi

test-contracts: ## Run contract unit tests
	@if [ -f contracts/Cargo.toml ]; then cargo test --manifest-path contracts/Cargo.toml; \
	else echo "skip: contracts/Cargo.toml not present yet (lands in C8)"; fi

# ---------------------------------------------------------------------------
# Frontend (Next.js)
# ---------------------------------------------------------------------------
build-frontend: ## Build the Next.js frontend
	@if [ -f frontend/package.json ]; then cd frontend && npm run build; \
	else echo "skip: frontend/package.json not present yet (lands in C15)"; fi

test-frontend: ## Run frontend tests
	@if [ -f frontend/package.json ]; then cd frontend && npm test; \
	else echo "skip: frontend/package.json not present yet (lands in C15)"; fi

clean: ## Remove build artifacts
	@rm -rf circuits/build contracts/target frontend/.next frontend/out
	@echo "cleaned build artifacts"
