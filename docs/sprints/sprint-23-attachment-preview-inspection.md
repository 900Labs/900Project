# Sprint 23: Attachment Preview and Incoming Inspection

## Goal

Close the attachment-review gap left after the earlier attachment sprints by adding a bounded inline preview surface for local attachments and a reviewed incoming-side inspection path for bundle-import conflicts, without widening the shell capability boundary into arbitrary file access.

## Delivered

- Added backend-owned attachment preview payloads for live local attachments:
  - images and PDFs return inline `data:` URLs
  - text-like files return bounded text previews
  - oversized or unsupported files return explicit unsupported preview metadata
- Added reviewed incoming-attachment inspection commands for bundle-import conflict review:
  - inline preview of incoming attachment bytes from the `.900proj` archive
  - open incoming attachment in the platform default application
  - reveal incoming attachment in the platform file manager
- Added an app-state import preview context that caches:
  - the reviewed bundle path
  - the incoming attachment metadata keyed by conflicted attachment ID
- Extended attachment conflict summaries so the shell receives incoming attachment metadata even when the local attachment row is already deleted.
- Added inline attachment preview UI in the attachment panel plus local/incoming preview, open, and reveal actions inside the import conflict details drawer.
- Added focused regression coverage for:
  - local text attachment preview from workspace storage
  - incoming attachment conflict preview metadata
  - frontend attachment preview helper behavior
- Updated README, architecture docs, local-validation notes, and `LEARNINGS.md` so future maintainers can reason about the preview boundary and the local-validation gotchas.

## Validation

- Passed: `cargo fmt --check --manifest-path src-tauri/Cargo.toml`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-cargo-check cargo check --manifest-path src-tauri/Cargo.toml`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-cargo-check cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml` with 26 tests

## Validation Notes

- Frontend local validation in this Codex desktop environment continued to hit the known silent Node stall family while loading repo and dependency files.
- During this sprint, the stall was confirmed to extend into `node_modules` placeholder files as well as repo source files:
  - `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json`
  - targeted `./node_modules/.bin/vitest run ...`
  - targeted `./node_modules/.bin/eslint ...`
  - `node -e "import('./vite.config.ts')"`
- Repo and dependency hydration was attempted with `brctl download`, and the local-validation docs were updated accordingly, but a clean frontend command completion was still not available from the Codex desktop shell during this sprint closeout.
- A post-review CI fix also tightened the frontend test fixtures so explicit `incoming_attachment: null` overrides are preserved instead of being hidden by default-value helpers.
- No validation processes should be left running after sprint closeout.

## Follow-on Work

- Attachment preview remains intentionally bounded to images, PDFs, and text-like files. Richer media-specific renderers should stay opt-in and keep the same backend review boundary.
- The merge model still offers only `keep_local` and `use_incoming`. If future review shows attachment-specific merge decisions are needed, build them on top of the reviewed conflict fingerprint contract added in Sprint 18 and tightened in Sprint 19-20.
