# Sprint 37: Release Rehearsal and Recovery Hardening

## Goal

Turn release publication and maintainer recovery into one repo-owned contract so contributors can recover from a bad staged artifact, a bad updater manifest, or an interrupted draft-release upload without rebuilding the entire release flow from chat history.

## Changes

- Added a shared release publish/recovery script at `scripts/release/release-publish-assets.js`.
  - The script collects staged artifacts into `release-publish/`, rebuilds `latest.json` when needed, verifies the publish directory, and optionally creates or updates the draft GitHub release with the exact verified files.
  - Recovery flags support the repeatable drills the roadmap called out:
    - `--skip-collect true` to reuse an existing `release-publish/`
    - `--skip-updater-manifest true` to keep an already-reviewed `latest.json`
    - `--publish true` to rerun only the draft-release upload path
- Added flag-based CLI support to `scripts/release/stage-release-artifacts.js`, `scripts/release/collect-publish-assets.js`, and `scripts/release/build-static-updater-json.js` so maintainers can rerun the release path without shell-only env wiring.
- Added shared test fixtures in `scripts/release/release-test-fixtures.js` and new release recovery coverage in `scripts/release/release-publish-assets.test.js`.
- Updated the release workflow so the `publish_release=true` path uses the same repo-owned publish/recovery script that local maintainers use.

## Recovery Contract

- One bad staged artifact:
  - obtain the corrected bundle output for the affected variant
  - restage that variant into `release-downloads/<variant>/` so the corrected file set and the corrected `release-manifest.json` stay together
  - rerun `npm run release:publish:assets` to rebuild and verify `release-publish/`
  - rerun `npm run release:publish:assets` with `--publish true --skip-collect true --skip-updater-manifest true` to upload the already-verified files
- One failed updater manifest:
  - keep `release-downloads/` and `release-publish/`
  - rerun `npm run release:publish:assets` with `--skip-collect true` so `latest.json` is rebuilt from the staged updater artifacts
- Interrupted draft-release publish:
  - reuse the same `release-publish/`
  - rerun `npm run release:publish:assets` with `--publish true --skip-collect true --skip-updater-manifest true`

## Validation

- Passed: `node --test scripts/release/release-artifacts.test.js scripts/release/release-verification.test.js scripts/release/release-publish-assets.test.js`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-verify-sprint37 ./scripts/verify-local.sh`
- Passed: `git diff --check`
- Observed: the full local closeout still reports the pre-existing five self-closing `<iframe />` warnings in `src/App.svelte` during `svelte-check` and `vite build`
- Pending at this stage of the note: PR CI after the sprint branch is pushed

## Maintainer Note

Do not patch only `release-publish/` when a staged artifact changes. Recovery stays trustworthy only when the corrected artifact is restaged together with its corrected per-variant `release-manifest.json`, and the flattened publish directory is then rebuilt from that reviewed staged source.
