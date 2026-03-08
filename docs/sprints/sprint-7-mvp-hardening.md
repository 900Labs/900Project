# Sprint 7: MVP Hardening

## Goal

Add the first real hardening layer before the v1.0 release candidate: workspace locking, reduced desktop permissions, initial English/French localization, and release workflow scaffolding.

## Delivered

- Added backend-enforced workspace lock state and Tauri commands to configure, lock, unlock, and inspect lock status.
- Removed unused Tauri filesystem and store plugins from the desktop shell and reduced the default capability to `core:default`.
- Switched Tauri frontend build hooks to `pnpm` while keeping local verification tolerant of environments that still only expose `npm`.
- Added a first language layer for English/French shell copy and localized Gantt header rendering.
- Added CI concurrency cancellation and a manual cross-platform release workflow.
- Updated architecture and process docs for Sprint 7 release responsibilities.

## Validation

- `cargo fmt --check --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-s7 cargo check --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-s7-test cargo test --manifest-path src-tauri/Cargo.toml`
- `npm run test`
  - Reproduced the known Codex desktop stall pattern after the `vitest run` banner; no additional diagnostics were emitted locally.
- `npm run check`
  - Reproduced the known Codex desktop stall pattern after the `svelte-check --tsconfig ./tsconfig.json` banner; no additional diagnostics were emitted locally.

## Notes

- The lock model is intentionally local-only and stored in `app_settings`.
- French coverage is intentionally partial but real; untranslated strings currently fall back to English.
- Release automation is now present, but the offline Windows installer split and signed updater publication remain follow-on work.
