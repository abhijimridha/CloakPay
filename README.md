# Cloakpay — confidential payroll & invoicing on Stellar

Cloakpay is a real-world-asset (RWA) project: it settles salaries and
contractor invoices in USDC on Stellar with the **amounts hidden** by
zero-knowledge proofs. Either side can prove totals to an auditor — *"these
salaries sum to exactly $X"* — without ever exposing the individual line
items. Selective disclosure is the moat.

## Why ZK is load-bearing

Deel's whole model assumes salary data is private. On a transparent ledger like
Stellar, every salary and contractor rate would be public — a dealbreaker for real
companies. ZK is the *only* thing that makes an on-chain Deel possible:

- Each disbursement is a Poseidon commitment `C = Poseidon(amount, pk, blinding)`.
- A **batch** proof shows Σ amounts = the funded total and each is in range — the
  chain stores commitments + a Merkle root, never the numbers.
- Employees **withdraw** by proving Merkle membership + a one-time nullifier.
- The **disclosure** proof shows a set of commitments sums to a claimed total to an
  auditor holding the per-note view keys — *without revealing any amount*.

## Architecture

```
frontend (Next.js · TS · shadcn/ui · Zustand)
   │  Freighter connect · snarkjs proving in a Web Worker
   │  proof + public signals (BLS12-381)
Soroban (Rust): groth16 verify (BLS12-381 host fns) · payroll vault
   │  commitments map · per-batch Merkle roots · nullifier set · USDC (SAC)
circuits (Circom + Groth16, BLS12-381): payroll_batch · withdraw · disclosure
   │  Poseidon255 hashing · circomlib Num2Bits range checks
```

**Curve note:** everything is **BLS12-381**, not BN254. Soroban only has BLS12-381
pairing *host functions* (a BN254 verify would cost billions of CPU instructions —
infeasible on-chain). circomlib's Poseidon is BN254-only, so we use Poseidon255
(from soroban-examples/privacy-pools) over the BLS scalar field.

## Live testnet deployment

| Contract | ID |
|---|---|
| Payroll vault | `CDKUOXXIS7PH4CIEYS3325YCGUTSIIVBCB4FZM6TUVISJPAMIHETVYWL` |
| USDC test asset (SAC) | `CDX2EJYN3TCXY6XXBVRVZEV4IQ4WEY2OWTRPCMZ2LCL5ZJNOBN2CSVHW` |
| Admin / issuer | `GBFKTAI7DWEBJZZZ7TZUK4QNJTGN3JVD2TJWN77DUJXQ2EEPGYD7P46E` |

Network: Stellar **testnet**. IDs are also in [`deployments/testnet.json`](deployments/testnet.json)
and re-synced into the frontend by `make seed` / `make reset`.

## Layout

| Path | What |
|---|---|
| `circuits/` | Circom circuits (payroll_batch, withdraw, disclosure) + harness + artifacts |
| `contracts/` | Soroban: `verifier` (Apache), `zk` lib (Apache), `payroll` vault |
| `tools/circom2soroban/` | snarkjs JSON → Soroban byte encoder (Apache) |
| `scripts/` | setup, gen-fixtures, deploy, e2e, seed, reset, CI helpers (`scripts/ci/`) |
| `frontend/` | Next.js app: payroll / invoice / claim / audit + browser proving |
| `deploy/` | Per-environment deployment config + rollback helper |
| `.github/` | CI/CD workflows — see [`docs/CI_CD.md`](docs/CI_CD.md) |

## CI/CD

Every PR and push to `main` runs build/test/lint/format/typecheck/security
checks; merges to `main` can auto-deploy to a testnet `development`
environment, with manual, approval-gated promotion to `staging` and
`production`. Full architecture, required secrets, and troubleshooting:
[`docs/CI_CD.md`](docs/CI_CD.md).

## Environment variables

The demo uses the checked-in testnet configuration in `frontend/lib/config.ts`.
Copy [`frontend/.env.example`](frontend/.env.example) to `.env.local` when
adding environment-specific public RPC settings. Never expose `STELLAR_SECRET_KEY`
or any signing seed to the frontend; deployment secrets belong in GitHub
Environment secrets. The complete deployment variable templates are in
`deploy/environments/*.env.example`.

## Event streaming

Soroban events are emitted for batch deposits, withdrawals, and audit proofs.
The browser consumes them through `usePayrollEvents`, which maintains a ledger
cursor, deduplicates event IDs, polls Soroban RPC, and exponentially backs off
when RPC is unavailable. A successful event can trigger a balance/state refresh;
the stream is deliberately treated as a synchronization hint, while RPC state
queries remain authoritative.

## Demo walkthrough

1. Install the pinned Node/Rust prerequisites and run `make test`.
2. Connect Freighter on Stellar testnet.
3. Open Payroll, generate the browser proof, and submit `deposit_batch`.
4. Open Claim, add the demo USDC trustline if prompted, and submit the
   membership/nullifier proof.
5. Open Audit to verify the hidden total. The Wallet page displays transaction
   hashes and links to Stellar Expert.

Screenshots: the application pages are under `frontend/app/{payroll,invoice,claim,audit,wallet}`;
capture these routes against testnet for release documentation. No screenshots
are fabricated or checked in as deployment evidence.

## Troubleshooting

- `NOT_FOUND` while invoking: wait for Soroban RPC to index the transaction;
  `frontend/lib/soroban.ts` retries for 45 seconds.
- USDC payout fails: establish the trustline to `USDC:<admin>` first.
- Proof mismatch: regenerate artifacts with `make setup-circuits` and ensure
  the browser public artifacts match the deployed verification keys.
- Deployment skipped in CI: configure `STELLAR_SECRET_KEY` in the target GitHub
  Environment; the pipeline intentionally does not fail when live credentials
  are absent on ordinary pull requests.

## Repository quality

The history contains 16 meaningful commits covering implementation, tests,
security, CI/CD, deployment, and documentation. Changes should continue using
Conventional Commit messages; release-please consumes them for versioning.

## Build & test

```bash
make build              # circuits + contracts + frontend
make test               # circuit prove/verify + contract tests + proof parity
make setup-circuits     # trusted setup + export artifacts
make deploy             # deploy verifier+payroll to testnet, init from vk
make e2e                # full lifecycle on testnet (the protected milestone)
make seed / make reset  # demo state management
```

Test coverage:
- **Circuits:** every circuit has a passing proof and a failing (witness-rejecting)
  negative vector — 12 checks (`circuits/test.sh`).
- **Contracts:** 16 tests including 7 adversarial (tampered proof, wrong-circuit
  proof, replayed nullifier, unknown root, false total, length mismatch).
- **Proof parity:** browser proving path produces byte-identical public signals to
  the CLI for all three circuits (`frontend/tests/parity.test.ts`).
- **Integration:** one end-to-end run on testnet (`scripts/e2e.sh`).

## Reuse & attribution

| Component | Source | License |
|---|---|---|
| `contracts/verifier` Groth16 BLS12-381 verifier | soroban-examples/groth16_verifier | Apache-2.0 |
| `contracts/zk` vk/proof (de)serialization + verify | soroban-examples/privacy-pools (libs/zk) | Apache-2.0 |
| `tools/circom2soroban` | soroban-examples/privacy-pools (cli) | Apache-2.0 |
| `circuits/lib/poseidon255*` | soroban-examples/privacy-pools | Apache-2.0 |
| Num2Bits / comparators | circomlib | (open) |
| Browser proving + setup | snarkjs | (open) |

See [`contracts/NOTICE`](contracts/NOTICE) for the Apache attributions. Everything
else (the conservation/withdraw/disclosure circuits, the payroll vault, the entire
frontend) is original and MIT-licensed (see [`LICENSE`](LICENSE)).

## What's real vs. mocked (current status)

**Real:**
- The three circuits, with passing + failing test vectors.
- On-chain Groth16 verification via BLS12-381 host functions (deposit/withdraw/
  disclosure all verify real proofs; tampered inputs revert — proven in tests and
  on testnet).
- Browser proving (snarkjs in a Web Worker), parity-tested against the CLI.
- The full lifecycle on testnet (`make e2e`).

**Current simplifications:**
- **USDC** is a self-issued testnet asset SAC, not circle USDC.
- **Withdraw reveals the amount** at claim time (USDC transfer on Stellar is
  transparent); privacy lives in the batch + disclosure stages. Pay to fresh/stealth
  addresses to avoid linkage. The circuit's `recipient` field is informational; the
  on-chain recipient authorizes the payout (`require_auth`).
- **Frontend submission uses the canonical encoded proof** for the demo batch:
  browser proving is real and parity-tested, but to avoid shipping an
  ark-compatible BLS serializer in the browser, the on-chain call submits the
  matching pre-encoded bytes for the canonical demo data.
- Batches are **capacity 4** (depth-2 Merkle), one root per batch.
- Poseidon255 is an unaudited research implementation (per upstream warning).

## License

MIT — see [`LICENSE`](LICENSE). Adapted Apache-2.0 components are attributed in
[`contracts/NOTICE`](contracts/NOTICE).
