# Sprint 6: Backup, Export/Import, and Merge UX

## Goal

Deliver the first portable project transfer path for 900Project: safe workspace backup, `.900proj` export/import, manifest and checksum validation, and conflict reporting for divergent histories.

## Delivered

- Added workspace backup through SQLite's backup API.
- Added `.900proj` bundle export backed by a ZIP archive containing `manifest.json` and `payload.json`.
- Added checksum validation on import before any writes are applied.
- Added bundle payload export for sync-participating project records and relevant `change_log` history.
- Added change-log-aware import behavior that can:
  - apply missing incoming history
  - skip entities when local history is already ahead
  - surface `edit_vs_edit`, `delete_vs_edit`, and `no_common_ancestor` conflicts
- Added Sprint 6 Tauri commands and frontend actions for backup, bundle export, bundle import, and conflict reporting.
- Extended the backend tests to cover:
  - workspace backup
  - clean bundle round-trip import
  - edit-vs-edit conflict detection
  - delete-vs-edit conflict detection
- Fixed `time_entries` portability by appending `change_log` entries when timers are stopped.

## Key Files

- `src-tauri/src/db/mod.rs`
- `src-tauri/src/commands.rs`
- `src-tauri/src/lib.rs`
- `src-tauri/src/models.rs`
- `src-tauri/src/error.rs`
- `src-tauri/Cargo.toml`
- `src/lib/types.ts`
- `src/lib/api.ts`
- `src/App.svelte`

## Validation

- `CARGO_TARGET_DIR=/tmp/900project-s6 cargo check --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-s6 cargo test --manifest-path src-tauri/Cargo.toml`
- Local `npm run check` was attempted, but it stalled after the startup banner in the Codex desktop environment. CI should be treated as the authoritative frontend signal for this sprint branch.

## Notes

- Sprint 6 currently reports conflicts rather than offering full manual conflict resolution actions.
- `.900proj` currently transfers project-domain records and history, not future attachment content.
- Local-only tables remain excluded from portable bundle state by design.
