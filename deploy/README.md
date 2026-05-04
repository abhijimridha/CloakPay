# deploy/

Deployment-related configuration and utilities, separate from the app build
scripts in `scripts/`.

| Path | What |
|---|---|
| `environments/*.env.example` | One file per environment (development, staging, production). Documents the exact variables that environment needs; keys must match across all three (enforced by `scripts/ci/validate-env.sh`). |
| `rollback.sh` | Local equivalent of the CD workflow's rollback job: restores `frontend/lib/config.ts` from a previously recorded deployment snapshot. |

## How this maps to CI/CD

- `scripts/deploy.sh` does the actual on-chain work (build+deploy contracts,
  init verifier keys, record `deployments/<network>.json`). It's environment-agnostic —
  it just reads `NETWORK` and `IDENTITY` from the environment.
- `.github/workflows/cd.yml` sets `NETWORK`/`IDENTITY` per the target GitHub
  Environment (development/staging/production), imports that environment's
  `STELLAR_SECRET_KEY` secret, runs `scripts/deploy.sh`, then syncs
  `frontend/lib/config.ts` and smoke-tests the result.
- These `environments/*.env.example` files are the source of truth for what
  each environment needs — when adding a new required variable, add it to
  all three files (even if empty) so `validate-env.sh` catches drift, and
  add the corresponding secret in Settings → Environments.

## Rollback model

Soroban contracts are immutable once deployed — there is no "undo" for
on-chain state. "Rollback" here means: point the frontend back at the
previous contract IDs (fast, safe) and, if the bad deploy also corrupted
on-chain state, deploy a fresh vault from scratch (`make reset`) against the
restored config instead of trying to mutate the broken one.

```bash
# Local rollback: restore frontend/lib/config.ts from a saved snapshot
./deploy/rollback.sh deployments/testnet.json.bak
```

In CI, use the `CD` workflow's `workflow_dispatch` with `action: rollback`
and the run ID of the deployment you want to restore — see
[`docs/CI_CD.md`](../docs/CI_CD.md#rollback).
