# Sprint 54 Recovery Incident Fixture Pack

Sprint 54 adds a bounded maintainer command that turns an existing recovery-drill artifact set into a deterministic recovery incident fixture pack.

## Scope

- Added `npm run maintainer:recovery:fixtures`.
- Added `scripts/maintainers/recovery-incident-fixtures.js`.
- Added focused Node tests in `scripts/maintainers/recovery-incident-fixtures.test.js`.
- Added maintainer/contributor process guidance in `docs/process/recovery-incident-fixtures.md`.

## Contract Delivered

The command reads an existing recovery-drill report plus its scenario artifacts and emits a separate output pack that stays public-safe and machine-readable.

The pack covers the current drill classifications:

- `recoverable`
- `blocked`
- `manual_intervention_required`

The implementation keeps provenance narrow by recording only repo-relative pointers, file sizes, and SHA-256 digests for the drill artifacts already named by `artifacts/recovery-drill/report.json`, plus an explicit missing-after-repair marker for the current prune boundary where the repaired orphan blob no longer exists by design.

## Output Shape

- summary file: `artifacts/recovery-incident-fixtures/report.json`
- per-incident files: `artifacts/recovery-incident-fixtures/incidents/<scenario-id>.json`

The command rewrites only its managed output root and refuses to reuse the recovery-drill root as output.

## Failure Rules

The command fails loudly when:

- the drill root or report is missing
- the report is malformed
- a required classification is absent
- a scenario root or step artifact named by the report is missing, unless the current explicit prune repair step intentionally deleted the repaired orphan blob
- a reported path escapes the repo-owned drill root
- detail strings include absolute filesystem paths
- the chosen output root overlaps the recovery-drill root

## Validation

Validated locally with:

- `node --test scripts/maintainers/recovery-incident-fixtures.test.js`
- `node --test scripts/maintainers/recovery-incident-fixtures.test.js scripts/maintainers/evidence-freshness.test.js scripts/maintainers/rotation-drill.test.js`
- `npm run test:maintainers`
- `npm run maintainer:evidence:freshness`
- `npm run maintainer:rotation:drill`
- `npm run maintainer:recovery:drill`
- `npm run maintainer:recovery:fixtures`
- `./scripts/verify-local.sh`
- `git diff --check`
- `git diff --cached --check`

Reviewer follow-up fixes in this sprint:

- reject overlapping output roots before any managed output cleanup can delete the drill input
- reject generic absolute-path leaks in scenario and step detail strings
- keep the documented `missing_after_step` contract aligned with the maintained prune repair boundary
- extend the maintainer rotation checker so the new issue-triage recovery-fixture route cannot drift silently

External-state note:

- PR #53 GitHub Actions failed before runner startup because of the repository billing/spending-limit blocker; local validation remained green and the failure annotations point to billing rather than repo code.
