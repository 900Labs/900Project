# Maintainer Evidence Freshness

Sprint 53 adds the repo-owned drift checker, Sprint 54 extends that checker over the recovery-incident fixture surface, Sprint 55 extends it again over the contributor validation sandbox, Sprint 56 extends it over the durability stewardship route, Sprint 57 extends it over the validation-receipt route, Sprint 58 extends it over the fixture-provenance route, Sprint 59 extends it over the review-dossier route, Sprint 60 centralizes the ordered-lane status tokens, Sprint 67 updates that status contract to the final no-active-continuation closeout state, Sprint 68 extends the checker over the standalone temp-artifact hygiene route, Sprint 69 extends it over the standalone repo-artifact hygiene route plus ignore-boundary expectations, Sprint 70 extends it over the latest standalone follow-on note pointers and warning-cleanup validation notes, and Sprint 71 extends it over the duplicate-copy hygiene route and latest standalone follow-on pointers so the maintainer evidence map stays aligned with the repo-owned commands, artifact names, and ordered sprint lane it advertises. Sprint 72 adds public-release metadata and release workflow script-path validation; the script-path guard lives in [Release boundary regressions](../process/release-boundary-regressions.md).

## Purpose

Run this checker when a branch changes maintainer docs, maintainer-facing scripts, generated evidence names, the continuation or closeout status, or the ordered additional-scope lane.

The checker is intentionally narrow. It verifies that the documented maintainer evidence surface still matches the current repo contract. It is not a runtime smoke test, a release client, or a generic doc-site builder.

## Command

Run from the repo root:

```bash
npm run maintainer:evidence:freshness
```

The command prints one machine-readable JSON report to stdout on both success and failure.

## What It Guards

The checker currently keeps these contracts aligned:

- maintainer command entrypoints in `package.json` and required shell scripts
- continuation-status and closeout-state wording in `README.md` and the post-v1.1 roadmap docs
- maintainer routing docs in:
  - `docs/maintainers/handoff-pack.md`
  - `docs/maintainers/ops-kit.md`
  - `docs/maintainers/rotation-drill.md`
- issue-kit artifact names and allowlisted repo evidence paths from `docs/maintainers/issue-reproduction-kits.md`
- release-witness artifact names and ledger paths from `docs/process/release-witness-pack.md`
- release workflow script-path routing from `docs/process/release-boundary-regressions.md`
- recovery-drill artifact paths from `docs/process/recovery-durability-drill.md`
- durability stewardship routing from `docs/process/durability-stewardship.md`
- validation-receipt routing from `docs/process/validation-receipts.md`
- fixture-provenance routing from `docs/process/fixture-provenance-ledger.md`
- review-dossier routing from `docs/process/review-dossier-pack.md`
- recovery-incident fixture pack artifact paths from `docs/process/recovery-incident-fixtures.md`
- temp-artifact hygiene routing from `docs/process/temp-artifact-hygiene.md`
- repo-artifact hygiene routing and ignore-boundary expectations from `docs/process/repo-artifact-hygiene.md` and `.gitignore`
- duplicate-copy hygiene routing from `docs/process/duplicate-copy-hygiene.md`
- contributor validation sandbox routing from `docs/contributors/validation-sandbox.md`
- validation routing in `docs/process/local-validation.md`

## Expected Evidence Surface

The checker fails if the maintainer docs stop advertising the current repo-owned evidence contract, including:

- `issue-summary.md`
- `issue-reproduction-kit.json`
- `evidence/support-bundle/support-bundle.json`
- `release-publish/release-evidence-ledger.json`
- `artifacts/transfer-fixtures/catalog.json`
- `artifacts/performance-gates/report.json`
- `artifacts/compatibility-matrix/report.json`
- `release-witness/release-witness.json`
- `release-witness/evidence/`
- `release-witness/evidence/release-boundary/release-boundary-regressions.json`
- `release-witness/evidence/github-release/github-release-snapshot.json`
- `artifacts/recovery-drill/report.json`
- `artifacts/recovery-drill/compatibility-matrix/report.json`
- `docs/process/durability-stewardship.md`
- `docs/process/validation-receipts.md`
- `artifacts/fixture-provenance-ledger/report.json`
- `review-dossier.json`
- `review-dossier.md`
- `artifacts/recovery-incident-fixtures/report.json`
- `release-downloads/`
- `release-publish/`
- `release-witness/`

## Update Rule

When this checker fails, fix the owner, not just the symptom:

1. If docs are stale, update the affected docs in the same branch as the contract change.
2. If the artifact name or command changed intentionally, update the owning script, this checker, the affected docs, and the sprint note together.
3. If the continuation-status contract or ordered lane changed, update `README.md`, the roadmap docs, `docs/maintainers/handoff-pack.md`, `docs/maintainers/ops-kit.md`, `docs/process/local-validation.md`, this checker, and the new sprint note together.
4. If a standalone maintainer route such as temp-artifact hygiene or repo-artifact hygiene changes, update the owning process doc, maintainer routers, local-validation notes, this checker, and the new sprint note together.

Do not merge a maintainer-surface rename that leaves the docs advertising the previous artifact path or sprint status.

## Validation

Focused command-level coverage lives in:

```bash
node --test scripts/maintainers/evidence-freshness.test.js
```

The broader validation path is:

- focused command contract: `npm run maintainer:evidence:freshness`
- focused test coverage: `node --test scripts/maintainers/evidence-freshness.test.js`
- maintainer suite: `npm run test:maintainers`
- baseline repo verifier: `./scripts/verify-local.sh`
