# Sprint 55: Contributor Validation Sandbox

Sprint 55 turns the broad contributor starter lane from Sprint 52 into one exact validation sandbox tied to the now-stable fixture and evidence surface.

## Scope

- add `npm run contributor:validation:sandbox` backed by `scripts/contributors/validation-sandbox.js`
- add focused Node coverage in `scripts/contributors/validation-sandbox.test.js`
- publish one contributor-facing validation-sandbox guide in `docs/contributors/validation-sandbox.md`
- route the maintainer handoff pack, ops kit, issue triage guide, rotation drill, and evidence-freshness guard through the new contributor validation command
- harden the recovery incident fixture pack so it rejects Windows UNC and single-rooted Windows absolute paths in detail strings

## Artifacts

- `npm run contributor:validation:sandbox`
- `docs/contributors/validation-sandbox.md`
- continuity updates across `README.md`, `CONTRIBUTING.md`, maintainer docs, and roadmap status markers
- focused recovery-fixture hardening in `scripts/maintainers/recovery-incident-fixtures.js`

## Validation

Focused validation passed:

- `npm run contributor:validation:sandbox`
- `npm run contributor:starter:check`
- `node scripts/maintainers/evidence-freshness.js`
- `node --test scripts/contributors/validation-sandbox.test.js scripts/contributors/starter-kit.test.js scripts/maintainers/recovery-incident-fixtures.test.js scripts/maintainers/rotation-drill.test.js scripts/maintainers/evidence-freshness.test.js`
- `git diff --check`

Broader closeout validation passed:

- `./scripts/verify-local.sh`

Known baseline warning state during the full verifier:

- `svelte-check` and `vite build` still report the existing five self-closing `<iframe />` warnings in `src/App.svelte`. Sprint 55 did not widen or reduce that baseline; the verifier otherwise passed end to end.

PR CI external-state exception:

- PR run `28651917710` failed before any runner steps started.
- `gh pr checks 54` reported `Frontend` and `Rust` as failed in about three seconds and `Tauri Smoke` as skipped.
- `gh run view 28651917710 --json status,conclusion,name,headSha,event,jobs` showed empty `steps` arrays for `Frontend` and `Rust`, which is consistent with the jobs never actually starting.
- `gh api repos/900Labs/900Project/check-runs/84971753269/annotations` and `gh api repos/900Labs/900Project/check-runs/84971753272/annotations` both returned the same GitHub-side billing blocker:
  - `The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings`

## Contract Delivered

The contributor sandbox is intentionally smaller than the maintainer surface. It exists to prove:

- which repo-owned commands stay public-safe for contributors
- which artifact paths are the source of truth for fixture and evidence reruns
- where contributors must stop before they drift into maintainer-only release, recovery-drill, signing, notarization, or publish-state work

This sprint also closes the remaining Windows absolute-path leak in the Sprint 54 recovery replay packer so public-safe drill artifacts reject UNC and single-rooted Windows path fragments the same way they already rejected POSIX and drive-letter paths.
