# Sprint 29: Import Conflict Bulk Actions

## Goal

Extend grouped import-conflict review so the reason-level toolbar can apply the new attachment hybrid strategies in bulk, while still respecting the backend's attachment-only eligibility rules and preserving the existing reviewed conflict fingerprint contract.

## Delivered

- Extended `src/lib/import-resolutions.ts` with strategy-aware grouped resolution filtering so attachment-only hybrid strategies are only applied to conflicts that can legally accept them.
- Extended `src/lib/import-conflicts.ts` with `hybridAttachmentCount` so grouped import-review sections know when attachment-only bulk file actions are available.
- Updated `src/App.svelte` so grouped import-conflict toolbars can now apply:
  - `keep_local`
  - `keep_local_file`
  - `use_incoming_file`
  - `use_incoming`
  while clearly warning that the file-level bulk actions only apply to eligible attachment conflicts in that group.
- Added regression coverage in:
  - `src/lib/import-resolutions.test.ts` for grouped hybrid selection filtering and strategy applicability
  - `src/lib/import-conflicts.test.ts` for grouped hybrid attachment counts
  - `src/lib/i18n.test.ts` for the new grouped hybrid hint copy
- Updated README, architecture docs, sprint notes, and `LEARNINGS.md`.

## Validation

- Passed: `git diff --check`
- Local frontend validation hit the known no-output stall on:
  - `./node_modules/.bin/vitest run src/lib/import-conflicts.test.ts src/lib/import-resolutions.test.ts src/lib/i18n.test.ts`

## Validation Notes

- Sprint 29 started after PR #27 merged and after the matching post-merge `main` CI run had already cleared `Frontend` and `Rust`, while the post-merge `Tauri Smoke` job was still running in parallel.
- The targeted local Vitest process was terminated after the same silent-stall pattern repeated. No further frontend-local result was available from this Codex desktop shell.

## Follow-on Work

- Grouped attachment bulk actions improve review speed, but they still intentionally reuse the existing per-conflict resolution payload. They do not introduce a second backend merge contract.
- Future post-v1.1 merge work should still decide carefully whether any further attachment merge convenience belongs in the reviewed resolution model or would be safer as post-import repair flows.
