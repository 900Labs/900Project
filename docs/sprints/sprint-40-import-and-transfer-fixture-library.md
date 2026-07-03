# Sprint 40: Import and Transfer Fixture Library

## Goal

Turn the reviewed import/export paths into public, reproducible maintainer fixtures without introducing new runtime merge behavior, backend review sessions, or generic file-path capabilities.

## Delivered

- Added a Rust-owned transfer fixture library in `src-tauri/src/fixture_library.rs` plus the CLI entrypoint `src-tauri/src/bin/transfer-fixtures.rs`.
- Added maintainer entrypoints in `package.json`:
  - `pnpm run fixtures:transfer:refresh`
  - `pnpm run fixtures:transfer:smoke`
- The generator now materializes a public catalog under `artifacts/transfer-fixtures/` with three repo-owned scenarios:
  - `roundtrip-basic`
  - `attachment-conflict-review`
  - `stale-attachment-repair`
- Added transfer-fixture process docs and provenance notes:
  - `docs/process/transfer-fixtures.md`
  - `tests/fixtures/transfer/README.md`
  - `docs/process/local-validation.md`
- Updated roadmap continuity docs so the remaining post-v1.1 lane is execution-ready for community maintainers:
  - `docs/roadmaps/post-v1.1-execution-plan.md`
  - `docs/roadmaps/post-v1.1-polish.md`
  - `docs/roadmaps/post-v1.1-implementation-map.md`
- Extended the transfer architecture notes in `docs/architecture/backup-export-import-and-merge.md` to document the generated fixture boundary and the workspace-plus-sidecar attachment-store rule.

## Validation

- Passed: `cargo fmt --manifest-path src-tauri/Cargo.toml`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-sprint40-cargo cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml generates_and_smokes_transfer_fixture_library`
- Passed: `npm run fixtures:transfer:refresh`
- Passed: `npm run fixtures:transfer:smoke`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-sprint40-cargo cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-sprint40-verify ./scripts/verify-local.sh`
- Passed: `git diff --check`

## Validation Notes

- Sprint 40 started after Sprint 39 merged at commit `e254024509563c101e760eb2969a2710f4f620f7`.
- The equivalent PR CI for Sprint 39 was fully green, including `Tauri Smoke` on run `28628799764`.
- The matching post-merge `main` run `28629592585` eventually completed green, including the duplicate post-merge `Tauri Smoke` job after Sprint 40 work had already started under the documented temporary exception.
- The `./scripts/verify-local.sh` run completed with the known baseline frontend warning state only: five existing self-closing `<iframe />` warnings from `src/App.svelte`, and no new frontend or Rust errors.
- The actual generated fixtures live under ignored `artifacts/transfer-fixtures/`; the committed source of truth is the generator, the smoke command, and the scenario/provenance docs.

## Follow-on Work

- Sprint 41 should treat the new transfer fixture library as evidence input for release ledgers and rollback drills instead of building those artifacts from ad hoc local states.
- Future transfer fixtures should continue to reuse existing backend import, preview, and attachment-update logic instead of introducing special fixture-only product commands.
- If a contributor needs more public transfer scenarios, add them through the generator first so the catalog and smoke path stay aligned.
