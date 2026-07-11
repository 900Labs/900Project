# Issue Reproduction Kits

Sprint 49 adds one repo-owned command that turns an exported support bundle plus selected repo-owned evidence into one issue-ready, public-safe handoff folder.

## Purpose

Use an issue reproduction kit when you need more than a raw support bundle but still must avoid sharing:

- a live workspace database
- a `.900proj` bundle
- attachment blobs
- absolute local paths
- raw command transcripts that can leak maintainer-specific paths

The issue kit is diagnostic-only. It is not a backup, not importable, and not a substitute for manual reproduction steps.

## Command

Run from the repo root after exporting a support bundle from the app:

```bash
npm run maintainer:issue-kit -- \
  --support-bundle /absolute/path/to/exported.support-bundle.json \
  --output-dir /tmp/900project-issue-kit
```

Optional evidence-category selection:

```bash
npm run maintainer:issue-kit -- \
  --support-bundle /absolute/path/to/exported.support-bundle.json \
  --output-dir /tmp/900project-issue-kit \
  --include release-evidence,performance
```

Supported `--include` categories:

- `transfer-fixtures`
- `compatibility`
- `performance`
- `release-evidence`
- `all`

Default categories are intentionally narrow:

- `transfer-fixtures`
- `compatibility`

## Output Contract

The command prints one machine-readable JSON report to stdout and writes:

- `issue-summary.md`
- `issue-reproduction-kit.json`
- `evidence/support-bundle/support-bundle.json`
- copied repo-owned evidence under `evidence/` for the requested categories that exist in the current checkout

The copied support-bundle filename is fixed so maintainer-local filenames do not leak into issues.
The command also validates exact scalar types and nullability, writes a normalized allowlisted support artifact, and never copies the raw supplied JSON. A random `{"format_version":1}` file, nested object in a scalar field, extra private field, absolute path, secret-like value, symlink, or hard link is rejected.

## Evidence Rules

The command copies only this public-safe allowlist from the current checkout:

- `release-publish/release-evidence-ledger.json`
- `artifacts/transfer-fixtures/catalog.json`
- `artifacts/performance-gates/report.json`
- `artifacts/compatibility-matrix/report.json`

It does not:

- copy workspace rows from SQLite
- copy attachment blobs or previews
- copy `.900proj` bundles
- trust arbitrary support-bundle paths
- widen the support bundle into a generic archive format

If a requested allowlisted repo artifact is absent, the kit records that explicitly in both `issue-summary.md` and `issue-reproduction-kit.json`.

If the support bundle and current checkout disagree about evidence availability, the kit records the mismatch instead of hiding it.
If you rerun the command into the same output directory, it builds and scans a sibling temporary kit and atomically replaces the prior output. Failure leaves the prior known-good kit intact.

## Category Guidance

Use the smallest category set that answers the report:

- `transfer-fixtures`
  - default for import/export and attachment-review regressions
- `compatibility`
  - default for older workspace or bundle claims
- `performance`
  - add only when the report is about scale, export latency, or responsiveness thresholds
- `release-evidence`
  - add only when the report is about release publication, manifests, or updater provenance
- `all`
  - use only when one issue genuinely crosses fixture, compatibility, performance, and release evidence boundaries

## Intended Workflow

1. Export the support bundle from the app.
2. Run `npm run maintainer:issue-kit -- --support-bundle ... --output-dir ...`.
3. Attach `issue-summary.md`, `issue-reproduction-kit.json`, the copied support bundle, and any copied repo-owned evidence files under `evidence/`.
4. Add the exact reproduction steps, expected behavior, actual behavior, and whether the result reproduced locally, in PR CI, or in post-merge `main` CI.

If private workspace content is still required after generating the issue kit, stop and document that the current public-safe evidence boundary is insufficient for the case.

## Determinism

For the same support bundle and the same current-checkout evidence state, the machine-readable issue-kit manifest should be byte-stable across reruns. This lets maintainers compare outputs without timestamp noise and makes contract drift easier to catch in review.

## Validation

Focused command-level coverage lives in:

```bash
node --test scripts/maintainers/issue-reproduction-kit.test.js
```

The broader validation path is:

- focused command contract: `node --test scripts/maintainers/issue-reproduction-kit.test.js`
- maintainer suite: `npm run test:maintainers`
- baseline repo verifier: `./scripts/verify-local.sh`
