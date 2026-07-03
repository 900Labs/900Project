# Sprint 41: Release Evidence Ledger and Rollback Drill

## Goal

Turn the release rehearsal and recovery path into explicit repo-owned evidence instead of a maintainer-memory exercise by generating a machine-readable release ledger from the verified publish directory and pairing it with a concrete rollback drill doc.

## Changes

- Added a new release ledger generator in `scripts/release/release-evidence-ledger.js`.
  - The script verifies the same staged manifests and publish assets used by the release path.
  - It writes `release-publish/release-evidence-ledger.json` with:
    - verified variant and artifact counts
    - pointers to per-variant `release-manifest.json` files
    - pointers to `release-index.json`, optional `latest.json`, and verified publish assets
    - explicit publication-step and rollback-scenario mappings
    - supporting transfer-fixture evidence pointers when a local `artifacts/transfer-fixtures/catalog.json` is available
- Wired `scripts/release/release-publish-assets.js` to rewrite the ledger automatically after release verification and before any draft-release upload.
- Added release-ledger regression coverage in `scripts/release/release-evidence-ledger.test.js` and extended the publish-asset test to confirm the ledger is uploaded with the verified release asset set.
- Added maintainer docs:
  - `docs/process/release-rollback-drill.md`
  - updated `docs/process/release.md`
  - updated release architecture, local validation notes, roadmap status docs, `README.md`, and `LEARNINGS.md`

## Validation

- Passed: `node --test scripts/release/release-artifacts.test.js scripts/release/release-verification.test.js scripts/release/release-evidence-ledger.test.js scripts/release/release-publish-assets.test.js`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-sprint41-verify ./scripts/verify-local.sh`
- Passed: `git diff --check`
- Pending during note update: PR CI after branch push

## Validation Notes

- `./scripts/verify-local.sh` completed with the known baseline frontend warning state only: the existing five self-closing `<iframe />` warnings in `src/App.svelte`, with no new frontend or Rust failures.
- The release-ledger generator is also exercised indirectly by `scripts/release/release-publish-assets.test.js`, because the publish path now rewrites and uploads `release-evidence-ledger.json` as part of the verified asset set.

## Maintainer Note

The release evidence ledger is only trustworthy if the staged `release-downloads/` tree and the verified `release-publish/` directory remain the source of truth. Do not hand-edit flattened publish assets and then reuse the old ledger as if it still proves the release state.
