# Sprint 46: Schema Evolution and Compatibility Matrix

## Goal

Turn workspace and `.900proj` compatibility into one repo-owned maintainer contract with generated fixtures, a machine-readable report, and explicit unsupported legacy boundaries.

## Delivered

- Added a Rust-owned compatibility matrix module plus CLI entrypoint:
  - `src-tauri/src/compatibility_matrix.rs`
  - `src-tauri/src/bin/compatibility-matrix.rs`
- Added `npm run compatibility:matrix:run` as the maintainer-facing rerun command.
- Generated real compatibility fixtures and a `report.json` artifact for:
  - workspace schema versions 1, 2, and 3
  - bundle schema versions 1, 2, and 3 under manifest format version 1
- Added an explicit unsupported legacy case for schema-1 placeholder recurring-rule rows.
- Hardened migration behavior so non-empty legacy placeholder `recurring_task_rules` rows fail clearly instead of being dropped silently during migration.
- Updated roadmap, architecture, validation, maintainer, and learnings docs for the new compatibility contract.

## Validation

- `cargo fmt --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/private/tmp/900project-sprint46-cargo cargo test --manifest-path src-tauri/Cargo.toml compatibility_matrix -- --nocapture`
- `npm run compatibility:matrix:run`

## Validation Notes

- The Sprint 46 source of truth is the generated compatibility report under `artifacts/compatibility-matrix/report.json`.
- The matrix currently proves forward-load compatibility only. It does not claim downgrade support for older app builds.
- The unsupported schema-1 recurring-rule case is intentional and expected. The report should keep surfacing it as `expected_failure` until the product deliberately chooses a different legacy-data policy.
- PR #45 GitHub Actions run `28637227332` failed before any job steps started. Check-run annotations on `Frontend` (`84926002641`) and `Rust` (`84926002637`) report the same external GitHub billing or spending-limit blocker already seen in Sprint 44 and Sprint 45, so Sprint 46 relies on local validation evidence until repository billing is restored.

## Next Boundary

- Sprint 47: Capability and Secret-Boundary Regression Pack
- Sprint 46 intentionally stops at explicit compatibility policy and fixtures. It does not add downgrade export support, sync/mobile protocol work, or generic archive inspection convenience.
