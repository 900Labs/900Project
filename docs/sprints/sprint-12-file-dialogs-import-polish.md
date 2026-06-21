# Sprint 12: File Dialogs and Import Polish

## Goal

Polish the post-v1.1 desktop shell so attachment, export, backup, and bundle-transfer workflows feel native on desktop instead of path-entry-only, while also making import conflicts easier to review without changing the underlying merge rules.

## Delivered

- Added the Tauri dialog plugin to the shell and granted `dialog:default` capability permissions.
- Added native open/save dialogs for:
  - workspace creation and opening
  - attachment source selection
  - workspace backup destination selection
  - PDF and CSV export destination selection
  - `.900proj` import/export path selection
- Preserved manual export-path overrides so project refreshes do not overwrite user-chosen destinations.
- Added grouped import-conflict summaries with:
  - localized reason labels
  - localized explanatory guidance
  - per-record entity labels plus version summaries
- Extended the locale catalog across transfer/export shell copy and dialog titles.
- Added focused frontend helper coverage for:
  - file-dialog path unwrapping
  - import-conflict grouping
  - new transfer/i18n keys
- Added `VERIFY_FRONTEND_RUNNER=npm-exec` support to `./scripts/verify-local.sh` for environments where `pnpm run ...` remains unreliable interactively.
- Realigned `pnpm-lock.yaml` importer specifiers with `package.json` after the dialog plugin pin so `pnpm install --frozen-lockfile` stays green in CI.

## Validation

- `npm exec -- svelte-check --tsconfig ./tsconfig.json`
- `npm exec -- eslint src/lib src/main.ts vite.config.ts vitest.config.ts playwright.config.ts eslint.config.js`
- `npm exec -- vitest run`
- `npm exec -- vite build`
- `cargo fmt --check --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-s12-check cargo check --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-s12-test cargo test --lib --bins --tests --quiet --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-s12-test VERIFY_FRONTEND_RUNNER=npm-exec ./scripts/verify-local.sh`
- `pnpm install --frozen-lockfile`

## Follow-on Work

- Attachment preview/open behavior still needs a deliberate capability decision.
- Import conflict handling is still review-only; the shell does not yet support in-app pick-local/pick-incoming resolution actions.
- Release-signing automation and the offline Windows installer path remain separate follow-on work.
