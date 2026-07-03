# Sprint 42: Scale and Performance Gates

## Goal

Turn the product's scale and performance claims into repo-owned evidence by generating deterministic large-workspace and large-conflict fixtures, then timing the shipped backend read, preview, merge, and export paths against explicit thresholds.

## Changes

- Added a Rust-owned performance harness in `src-tauri/src/performance_harness.rs`.
  - The harness follows the same general pattern as Sprint 40's transfer-fixture library:
    - generate ignored fixtures under `artifacts/performance-gates/`
    - rerun them through a dedicated maintainer command
    - write a machine-readable report instead of relying on screenshots or one maintainer's notes
- Added a dedicated CLI entrypoint in `src-tauri/src/bin/performance-gates.rs`.
  - `refresh` rebuilds the fixture catalog.
  - `run` executes the gates and writes `artifacts/performance-gates/report.json`.
- Added maintainer package scripts:
  - `npm run performance:gates:refresh`
  - `npm run performance:gates:run`
- The current harness leaves behind four gate categories:
  - `workspace-scale`
    - a deterministic 1,008-task nested workspace with 12 attachments
    - checks workspace-open, startup-maintenance, and large-read query timing
  - `attachment-preview-scale`
    - reuses 6 sampled local attachments from the large workspace
    - checks bounded local preview latency on the existing preview path
  - `import-conflict-scale`
    - a deterministic reviewed attachment-conflict fixture with 48 conflicts
    - checks reviewed import-conflict generation plus incoming preview timing
  - `export-scale`
    - checks PDF, CSV, and `.900proj` export timing plus output-byte floors
- Updated roadmap continuity docs and added a dedicated continuation plan for the post-polish additional scopes:
  - `docs/roadmaps/post-v1.1-additional-scope-plan.md`

## Validation

- Passed: `cargo fmt --manifest-path src-tauri/Cargo.toml`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-sprint42-cargo cargo test --manifest-path src-tauri/Cargo.toml performance_harness::tests::writes_and_runs_performance_fixture_library -- --nocapture`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-sprint42-cargo cargo test --manifest-path src-tauri/Cargo.toml --bin performance-gates -- --nocapture`
- Passed: `npm run performance:gates:refresh`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-sprint42-cargo npm run performance:gates:run`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-sprint42-cargo ./scripts/verify-local.sh`
- Passed: `git diff --check`

## Validation Notes

- The generated fixture and report artifacts live under ignored `artifacts/performance-gates/` and are intentionally disposable.
- The current metrics are backend-path metrics, not full-shell paint or animation benchmarks.
- PR #41 stayed mergeable, but its `Tauri Smoke` check on workflow run `28633589148` never started on a runner. GitHub returned check-run annotation `84916176531`: `The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings`.
- After a doc-only follow-up commit, workflow run `28634084307` confirmed the same external blocker at the PR head: `Frontend` check-run `84916775647` and `Rust` check-run `84916775619` both failed before any steps started with the same billing annotation, and `Tauri Smoke` was skipped.
- On this machine, plain `npm run performance:gates:run` fell back to `src-tauri/target` and hit a local `No space left on device` error. Rerunning the same script with the already-populated `CARGO_TARGET_DIR=/tmp/900project-sprint42-cargo` succeeded cleanly.
- A local fallback `npm run tauri:build` was not used as a substitute for the blocked GitHub smoke job because the same disk-pressure constraint caused the `beforeBuildCommand` path to fail with local `ENOSPC`.
- Local run snapshot at implementation time:
  - workspace gate: 1 project, 1,008 tasks, 12 attachments, open `3ms`, overview `1ms`, project list `0ms`, task list `3ms`, task tree `6ms`, dashboard `1ms`
  - attachment preview gate: 6 sampled attachments, total preview `3ms`, slowest single preview `0ms`
  - import-conflict gate: 48 conflicts, import conflict review `23ms`, incoming preview `0ms`
  - export gate: PDF `35ms`, CSV `46ms`, bundle `253ms`, PDF bytes `1715`, CSV bytes `105571`, bundle bytes `139365`

## Maintainer Note

Do not treat `report.json` as proof of every UI performance claim. It proves the current backend-owned workspace, import-conflict, preview, and export paths against deterministic fixture sizes. If a future sprint wants to claim renderer or interaction smoothness, it should add that evidence explicitly instead of overloading these backend gates with misleading language.
