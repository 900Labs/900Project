# Sprint 68: Temp Artifact Hygiene

Sprint 68 is a standalone post-closeout maintainer follow-on. It does not reopen the ordered continuation lane after Sprint 67. The goal is to give maintainers one repo-owned path for diagnosing and cleaning stale `900project-*` temp artifacts, while stopping `./scripts/verify-local.sh` from leaving new auto-created verifier targets behind by default.

## Scope

- add one repo-owned `npm run maintainer:temp-hygiene` command with report and bounded delete modes
- keep cleanup limited to immediate `900project-*` entries under the known temp roots
- preserve explicit `CARGO_TARGET_DIR` reuse and opt-in retention with `VERIFY_KEEP_CARGO_TARGET_DIR=1`
- update maintainer docs, roadmap follow-on notes, local-validation guidance, and `LEARNINGS.md`

## Implementation

- Added [temp-artifact hygiene process notes](../process/temp-artifact-hygiene.md) plus a new maintainer command backed by [`scripts/maintainers/temp-artifact-hygiene.js`](../../scripts/maintainers/temp-artifact-hygiene.js).
- Added focused Node coverage in [`scripts/maintainers/temp-artifact-hygiene.test.js`](../../scripts/maintainers/temp-artifact-hygiene.test.js).
- Updated [`scripts/verify-local.sh`](../../scripts/verify-local.sh) so auto-created `900project-verify-*` targets are deleted on exit unless `VERIFY_KEEP_CARGO_TARGET_DIR=1` is set. Explicit `CARGO_TARGET_DIR` values are never removed automatically.
- Routed the new cleanup path through the maintainer handoff pack, ops kit, issue triage guide, rotation drill, contributor boundary notes, validation receipts, and evidence-freshness guard.
- Recorded Sprint 68 in the roadmap set as a standalone post-closeout follow-on while keeping the ordered continuation lane closed after Sprint 67.

## Validation

- `node --test scripts/maintainers/temp-artifact-hygiene.test.js`
- `node --test scripts/maintainers/rotation-drill.test.js`
- `node --test scripts/maintainers/evidence-freshness.test.js`
- `node --test scripts/maintainers/validation-receipts.test.js`
- `node --test scripts/contributors/validation-sandbox.test.js`
- `npm run maintainer:temp-hygiene`
- `npm run maintainer:evidence:freshness`
- `git diff --check`

## PR And CI Closeout

- PR: `#67` (`codex/sprint-68-temp-artifact-hygiene`)
- Local validation stayed on the narrow maintainer proof surface because this sprint changes repo-owned cleanup and docs contracts, not runtime product behavior.
- GitHub-hosted CI run `28715813677` did not start runners for `Frontend` or `Rust`; both checks failed immediately with the account-level billing annotation: `The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings`.
- `Tauri Smoke` was skipped because the required upstream jobs never started.
- Closeout interpretation: the local validation above is the authoritative Sprint 68 proof surface; the PR CI failure is an external billing blocker, not a repo regression.

## Follow-On Notes

- The ordered continuation lane remains closed after Sprint 67. Sprint 68 is documented as a standalone maintainer-operability follow-on only.
- Future maintainer cleanup work should stay prefix-bounded and repo-owned. Do not widen this route into generic machine-cache deletion without an explicit new sprint and updated docs.
