# Sprint 69: Repo Artifact Hygiene

Sprint 69 is a standalone post-closeout maintainer follow-on. It does not reopen the ordered continuation lane after Sprint 67. The goal is to give maintainers one repo-owned path for inspecting and cleaning generated artifact directories inside the checkout, while keeping tracked content, portable workspace state, and generic cache cleanup out of scope.

## Scope

- add one repo-owned `npm run maintainer:artifact-hygiene` command with report and bounded delete modes
- keep cleanup limited to known generated artifact roots under `artifacts/`, `release-downloads/`, `release-publish/`, `release-witness/`, and repo-root `.tmp-release-witness-*` directories
- preserve tracked content even when it appears under a managed path
- update maintainer docs, roadmap follow-on notes, local-validation guidance, and `LEARNINGS.md`

## Implementation

- Added [repo artifact hygiene process notes](../process/repo-artifact-hygiene.md) plus a new maintainer command backed by [`scripts/maintainers/repo-artifact-hygiene.js`](../../scripts/maintainers/repo-artifact-hygiene.js).
- Added focused Node coverage in [`scripts/maintainers/repo-artifact-hygiene.test.js`](../../scripts/maintainers/repo-artifact-hygiene.test.js).
- Updated [`.gitignore`](../../.gitignore) so generated `release-downloads/`, `release-publish/`, `release-witness/`, and repo-root `.tmp-release-witness-*` paths stay out of routine repo status noise.
- Routed the new cleanup path through the maintainer handoff pack, ops kit, issue triage guide, rotation drill, contributor boundary notes, validation receipts, and evidence-freshness guard.
- Recorded Sprint 69 in the roadmap set as a standalone post-closeout follow-on while keeping the ordered continuation lane closed after Sprint 67.
- Committed [`pnpm-workspace.yaml`](../../pnpm-workspace.yaml) with the reviewed `allowBuilds.esbuild: true` policy so fresh-clone `pnpm install --frozen-lockfile` does not stop on an untracked placeholder before `./scripts/verify-local.sh` can run.

## Validation

- `pnpm install --frozen-lockfile`
- `node --test scripts/maintainers/repo-artifact-hygiene.test.js`
- `node --test scripts/maintainers/rotation-drill.test.js`
- `node --test scripts/maintainers/evidence-freshness.test.js`
- `node --test scripts/maintainers/temp-artifact-hygiene.test.js`
- `node --test scripts/maintainers/validation-receipts.test.js`
- `node --test scripts/contributors/validation-sandbox.test.js`
- `npm run maintainer:artifact-hygiene`
- `npm run maintainer:evidence:freshness`
- `./scripts/verify-local.sh`
- `git diff --check`

## PR And CI Closeout

- PR: `#68` (`codex/sprint-69-repo-artifact-hygiene`)
- Local validation is the authoritative proof surface for this sprint because the repo-owned cleanup route, docs contracts, and fresh-clone install policy all passed through `./scripts/verify-local.sh`.
- GitHub-hosted CI run `28716749970` did not start runners for `Frontend` or `Rust`; both checks failed immediately with the account-level billing annotation: `The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings`.
- `Tauri Smoke` was skipped because the required upstream jobs never started.
- Closeout interpretation: the local validation above is the authoritative Sprint 69 proof surface; the PR CI failure is an external billing blocker, not a repo regression.

## Follow-On Notes

- The ordered continuation lane remains closed after Sprint 67. Sprint 69 is documented as a standalone maintainer-operability follow-on only.
- Future repo-local cleanup work should stay bounded to reviewed generated artifact families and tracked-content protection. Do not widen this route into generic source-tree deletion or workspace-data cleanup without an explicit new sprint and updated docs.
