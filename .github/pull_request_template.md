## Summary

<!-- What does this change do, and why? -->

## Area(s) touched

- [ ] Frontend (`frontend/`)
- [ ] Contracts (`contracts/`, `tools/circom2soroban/`)
- [ ] Circuits (`circuits/`)
- [ ] CI/CD (`.github/`, `scripts/`, `deploy/`)
- [ ] Docs

## Checklist

- [ ] Commits follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `feat!:`/`BREAKING CHANGE:`, etc.) — release-please uses these to version and changelog this change.
- [ ] `make build` / `make test` pass locally for the area(s) touched.
- [ ] If contract behavior changed: fixtures regenerated (`make fixtures`) and adversarial tests still pass.
- [ ] If circuit constraints changed: `circuits/test.sh` passes, including negative vectors.
- [ ] If frontend env config changed: `frontend/.env.example` (and `deploy/environments/*.env.example` if it's a deploy-time var) updated to match.
- [ ] No secrets, private keys, or `.env*` files committed.

## Testing

<!-- How did you verify this? Commands run, screenshots for UI changes, etc. -->
