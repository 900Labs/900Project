# Sprint 28: Attachment Hybrid Resolution

## Goal

Deliver the first attachment-specific merge strategies beyond `keep_local` and `use_incoming`, while preserving the existing reviewed conflict fingerprint checks and keeping the attachment capability boundary backend-owned.

## Delivered

- Extended the import resolution contract in `src-tauri/src/models.rs` and `src/lib/types.ts` with two attachment-only strategies:
  - `keep_local_file`
  - `use_incoming_file`
- Added backend attachment-resolution helpers in `src-tauri/src/db/mod.rs` that:
  - keep generic merge handling unchanged for non-attachment entities
  - treat `sha256`, `byte_size`, and `media_type` as one file-coupled unit
  - treat `file_name` and `task_id` as attachment details
  - reject hybrid requests unless the conflict is a live attachment `edit_vs_edit` case with both content and detail divergence
- Updated the frontend attachment helpers in `src/lib/attachments.ts` so the shell only offers hybrid strategies when the current attachment conflict can actually support them.
- Added the new hybrid resolution buttons to the import conflict UI in `src/App.svelte` and widened the action layout in `src/app.css`.
- Added locale coverage for the new attachment resolution labels in `src/lib/i18n.ts`.
- Added regression coverage in:
  - `src-tauri/src/db/mod.rs` for both hybrid strategies plus rejection of metadata-only hybrid attempts
  - `src/lib/attachments.test.ts` for frontend eligibility checks
  - `src/lib/import-resolutions.test.ts` for the expanded strategy payload
  - `src/lib/i18n.test.ts` for the new transfer labels
- Updated README, architecture docs, sprint notes, and `LEARNINGS.md`.

## Validation

- Passed: `cargo fmt --manifest-path src-tauri/Cargo.toml`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-cargo-check cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml`
- Local frontend validation hit the known no-output stall on:
  - `./node_modules/.bin/vitest run src/lib/attachments.test.ts src/lib/import-resolutions.test.ts src/lib/i18n.test.ts`

## Validation Notes

- The targeted local Vitest process was terminated after the known silent stall pattern repeated. No further frontend-local result was available from this Codex desktop shell.
- Passed: `git diff --check`

## Follow-on Work

- Hybrid attachment resolution is intentionally narrow. It does not attempt arbitrary field-level patch composition across entities.
- Future attachment merge work should decide carefully whether any further options belong in the reviewed resolution model or whether they would be better represented as explicit post-import repair flows.
