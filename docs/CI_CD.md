# CI/CD

This document describes the CI/CD pipeline: what runs where, what it checks,
how deployments work, what secrets it needs, and how to debug it when it's
red.

## Architecture

```
.github/workflows/
  ci.yml              orchestrator: detects changed areas, fans out in parallel
  ci-frontend.yml      \  reusable (workflow_call) — lint/format/typecheck/
  ci-contracts.yml      > dead-code/test/build for one area each. Called by
  ci-circuits.yml      /  ci.yml; not meant to be triggered directly.
  security.yml         secret scan, dependency audit, license check, SAST
  codeql.yml           CodeQL static analysis (JS/TS)
  cd.yml               deploy to development/staging/production
  release.yml          release-please: version, changelog, GitHub Release
  maintenance.yml       stale issues/PRs, Actions cache pruning
  dependabot.yml       dependency update PRs (npm, cargo, actions)

scripts/ci/            shell helpers the workflows call (also runnable locally)
  verify-lockfiles.sh   npm ci --dry-run / cargo check --locked per area
  validate-env.sh       env var + Stellar strkey sanity checks
  install-circom.sh     pinned circom install (cached in ci-circuits.yml)
  install-soroban-cli.sh pinned stellar CLI install (cached in cd.yml)

deploy/
  environments/*.env.example   documents required vars per environment
  rollback.sh                  local equivalent of cd.yml's rollback job
```

Why split into reusable workflows instead of one big file: `ci-frontend.yml`,
`ci-contracts.yml`, and `ci-circuits.yml` each own one area, can be tested/run
independently (`workflow_call`), and run **in parallel** as jobs of `ci.yml`
rather than as sequential steps in one file. `ci.yml` only fans out to the
areas whose files actually changed (via `dorny/paths-filter`), so a
frontend-only PR doesn't wait on a Rust toolchain install.

## Workflow responsibilities

| Workflow | Trigger | What it gates |
|---|---|---|
| `ci.yml` | PR to `main`, push to `main` | Build, test, lint, format, typecheck, dead-code, env validation for changed areas. `ci-required` is the single check to mark required in branch protection. |
| `security.yml` | PR, push to `main`, nightly | Secret scanning (TruffleHog + private-key grep), dependency vulnerability scan (npm audit, cargo-audit), license validation (cargo-deny + dependency-review-action), SAST (semgrep). |
| `codeql.yml` | PR/push touching `frontend/**`, weekly | CodeQL analysis for the JS/TS frontend. (CodeQL's Rust support isn't GA; clippy in `ci-contracts.yml` and semgrep in `security.yml` cover the Rust side.) |
| `cd.yml` | After CI succeeds on `main` (auto → development), or manual `workflow_dispatch` | Deploys contracts + syncs frontend config for the chosen environment. |
| `release.yml` | Push to `main`, manual | Maintains a release PR (version bump + changelog) via release-please; tags + creates a GitHub Release on merge, then attaches build artifacts. |
| `maintenance.yml` | Weekly, manual | Closes stale issues/PRs; prunes old Actions caches. |
| `dependabot.yml` | Weekly | Opens PRs for outdated npm/cargo/actions dependencies, grouped by minor/patch. |

## Pull request quality gates

Required checks (configure in **Settings → Branches → Branch protection
rules** for `main`, since this can't be set from workflow YAML):

1. `CI / CI required check` (from `ci.yml` — covers frontend/contracts/circuits)
2. `Security / Secret scanning`
3. `Security / Dependency review (PR diff)` (PR-only)
4. `Security / cargo audit + deny`
5. `Security / npm audit`
6. `CodeQL / Analyze (javascript-typescript)`

Recommended branch protection settings: require a PR before merging, require
the checks above to pass, require branches to be up to date, and enable
"Require conversation resolution before merging." Set this up once via
**Settings → Branches**, or with `gh`:

```bash
gh api -X PUT repos/<owner>/<repo>/branches/main/protection \
  -f required_status_checks[strict]=true \
  -f 'required_status_checks[contexts][]=CI required check' \
  -f enforce_admins=true \
  -f required_pull_request_reviews[required_approving_review_count]=1
```

## Deployment process

Environments: **development**, **staging**, **production** — each is a
[GitHub Environment](https://docs.github.com/en/actions/deployment/targeting-different-environments/using-environments-for-deployment)
of the same name (create them under **Settings → Environments**; `cd.yml`
references them, GitHub creates them automatically on first run, but
protection rules must be added manually).

| Environment | Network | Auto-deploy | Approval |
|---|---|---|---|
| development | Stellar testnet | Yes, on every successful CI run on `main` | None |
| staging | Stellar testnet (separate identity) | Manual (`workflow_dispatch`) | Recommended: 1 reviewer |
| production | Stellar **mainnet** (real funds) | Manual (`workflow_dispatch`) only | **Required**: add reviewers in Settings → Environments → production |

To deploy manually: **Actions → CD → Run workflow**, choose `environment`
and `action: deploy`. Production runs will pause for approval if reviewers
are configured on that environment — this is the deployment-approval gate;
it is not enforceable from workflow YAML alone.

What the deploy job does (`cd.yml` → `deploy`):
1. Builds contracts (`wasm32v1-none`, release) and `circom2soroban`.
2. Installs the `stellar` CLI and imports the environment's deploy identity
   from `secrets.STELLAR_SECRET_KEY`.
3. Backs up the current `deployments/<network>.json` and
   `frontend/lib/config.ts`.
4. Runs `scripts/deploy.sh` (deploys the USDC test SAC + payroll vault,
   initializes it with the circuit verification keys, records
   `deployments/<network>.json`).
5. Syncs `frontend/lib/config.ts` to the new contract IDs.
6. Smoke-tests: full `scripts/e2e.sh` lifecycle for development/staging;
   a read-only contract invoke for production (no state-mutating calls
   against real funds).
7. Uploads the deployment state (config + prior-state backup) as a
   90-day-retention artifact.

### Rollback

Soroban contracts are **immutable once deployed** — there is no on-chain
"undo." Rollback here means: point the frontend back at the previously
deployed contract IDs (fast, safe), and if the bad deploy also corrupted
on-chain state, deploy a fresh vault from scratch instead of trying to patch
the broken one.

- **In CI:** **Actions → CD → Run workflow**, `action: rollback`, and
  `rollback_from_run_id` set to the run ID of the deployment you want to
  restore (visible in that run's URL / the Actions list). This downloads
  that run's saved artifact and opens a PR restoring `frontend/lib/config.ts`
  — merge it to complete the rollback.
- **Locally:** `./deploy/rollback.sh <path-to-saved-deployments.json>`.

## Required GitHub secrets

Set per-environment under **Settings → Environments → &lt;env&gt; → Secrets**
(not repo-level, so `development`'s key can't deploy to `production`):

| Secret | Used by | Notes |
|---|---|---|
| `STELLAR_SECRET_KEY` | `cd.yml` | Funded Stellar secret key (`S...`) for that environment's deploy identity. **Never** commit this — see `scripts/ci/validate-env.sh` / `security.yml`'s private-key grep, which will fail the build if one leaks into source. |

Repo-level secrets (Settings → Secrets and variables → Actions):

| Secret | Used by | Notes |
|---|---|---|
| `GITHUB_TOKEN` | all workflows | Provided automatically by Actions; `release.yml` and `cd.yml`'s rollback PR need `contents: write` / `pull-requests: write` permissions, already set in those workflow files. |
| `GITLEAKS_LICENSE` | — | Not needed — this repo uses TruffleHog (no license required) for secret scanning, not gitleaks. |

## Environment configuration

- `frontend/.env.example` documents any `NEXT_PUBLIC_*` variables the
  frontend reads. `scripts/ci/validate-env.sh` fails CI if code references a
  `NEXT_PUBLIC_*` var that isn't documented there.
- `deploy/environments/{development,staging,production}.env.example`
  document each environment's deploy-time variables. All three **must have
  the same key set** (values differ, keys don't) — `validate-env.sh` checks
  this so environments can't silently drift apart.
- `frontend/lib/config.ts` holds the currently-deployed contract IDs;
  `validate-env.sh` sanity-checks they look like real Stellar strkeys.

## Release process

This repo uses [release-please](https://github.com/googleapis/release-please)
with [Conventional Commits](https://www.conventionalcommits.org/):

1. Merge PRs to `main` with conventional commit messages (`feat:`, `fix:`,
   `chore:`, `feat!:` or a `BREAKING CHANGE:` footer for majors).
2. `release.yml` keeps a **release PR** open on `main`, auto-updating the
   next version number and `CHANGELOG.md` as commits land.
3. Merge the release PR when ready to ship → release-please tags the commit
   and creates a GitHub Release.
4. The `attach-artifacts` job then builds contract `.wasm` files and a
   frontend build bundle, and uploads them to that Release along with a
   `SHA256SUMS.txt`.

Versioning is a single repo-wide semver (`release-type: simple` in
`release-please-config.json`) rather than per-package, since nothing here is
published to a package registry — the version just identifies "what state of
the whole repo is this."

## Performance notes

- **Caching:** npm (`actions/setup-node` built-in cache), cargo registry +
  target dirs (`actions/cache`, keyed on `Cargo.lock` hash), the compiled
  `circom` binary, and the one-time powers-of-tau file are all cached.
- **Parallelism:** `ci.yml`'s frontend/contracts/circuits jobs run
  concurrently, not sequentially. `security.yml`'s jobs (secret scan,
  dependency review, npm audit matrix, cargo audit, SAST) also run in
  parallel.
- **Path filtering:** `ci.yml` only runs the reusable workflows for areas
  that actually changed — a docs-only PR runs none of them.
- **Concurrency groups:** in-flight runs on the same ref are cancelled when
  a new push supersedes them (`ci.yml`, `security.yml`), so force-pushing to
  a PR doesn't queue redundant runs.

## Troubleshooting

**`ci-required` job is red but frontend/contracts/circuits jobs show
green/skipped:** check the individual job's `result` in the `ci-required`
step output — it treats anything other than `success`/`skipped` as a
failure, including `cancelled`.

**Lockfile verification fails (`npm ci --dry-run` or `cargo check
--locked`):** the lockfile is out of sync with its manifest. Run `npm
install` / `cargo build` locally in that directory and commit the updated
lockfile.

**`circuits/test.sh` fails on a fresh runner (slow or times out):** it
performs a one-time powers-of-tau ceremony before per-circuit Groth16 setup.
This is cached (`circuits-ptau-power12-v1`) after the first successful run —
a cache miss on every run usually means the cache key changed or the cache
was evicted; check **Actions → Caches**.

**`Security / Dependency review` fails on a PR with no obvious new
dependency:** it diffs the whole dependency graph, including transitive
bumps from a `package-lock.json`/`Cargo.lock` regeneration. Check the PR
comment it posts for the specific advisory or disallowed license.

**`cd.yml` deploy fails at "Import deploy identity":** `secrets.STELLAR_SECRET_KEY`
isn't set for that GitHub Environment, or the environment's protection rules
are blocking the job before it even reaches that step (check for a pending
approval under the run's summary page).

**`cd.yml` production run is stuck "Waiting":** that's the required-reviewer
approval gate on the `production` environment working as intended — an
authorized reviewer needs to approve the deployment from the run's page.

**Release PR isn't updating after merging commits to `main`:** release-please
only reacts to Conventional Commit prefixes; a commit message without
`feat:`/`fix:`/etc. (or squash-merged with a non-conventional title) won't
trigger a version bump.
