# Sprint 19: Conflict Detail UX

## Goal

Improve bundle-import conflict review confidence by showing backend-owned field diffs, side-by-side local versus incoming values, and project/task focus actions without changing the existing no-partial-write merge contract.

## Delivered

- Expanded `ConflictSummary` and the frontend TypeScript contract with:
  - `display_name`
  - `project_id`
  - `related_task_id`
  - `field_diffs[]`
- Added backend preview builders for portable entity types so Rust now authors the first-pass conflict review payload instead of leaving the shell to infer context from IDs alone.
- Added side-by-side field-diff rendering in the import report UI, including localized deleted-state handling derived from the directional operation metadata already added in Sprint 18.
- Added a local-record focus action that reloads the referenced project and selects the related task when a conflicted local task still exists.
- Extended locale coverage across all shipped languages for the new conflict-detail panel labels and actions.
- Added regression coverage that asserts edit-vs-edit and delete-vs-edit conflicts now return display names, project/task context, and field-level diffs.
- Updated README, architecture docs, and `LEARNINGS.md` for the new conflict-detail contract and the remaining field-label localization gap.

## Validation

- Passed: `cargo fmt --manifest-path src-tauri/Cargo.toml`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-cargo-check cargo check --manifest-path src-tauri/Cargo.toml`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-cargo-check cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml` with 19 tests
- Pending normal-terminal or CI confirmation: direct local frontend binaries in this Codex desktop environment
  - `./node_modules/.bin/vitest run src/lib/i18n.test.ts src/lib/import-conflicts.test.ts src/lib/import-resolutions.test.ts`
  - `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json`
- Passed: `git diff --check`

## Validation Notes

- The Rust path is green, including the new assertions for conflict preview metadata and field diffs.
- The local frontend validation pattern remains unchanged from earlier sprints in this Codex desktop environment: targeted `vitest` and `svelte-check` produced no output before manual interruption, so they were not treated as authoritative pass/fail signals.
- No lingering `vitest` or `svelte-check` processes were left running after those interruptions.

## Follow-on Work

- Localize backend-authored field labels inside `field_diffs` instead of leaving them as English-first strings.
- Add richer entity-type-specific focus or preview flows for conflicts that are not task-centric, especially attachments and other non-task project records.
- Decide whether future sync lineage should preserve stronger post-resolution provenance than the current local merge-resolution metadata.
