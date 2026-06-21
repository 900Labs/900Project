# Sprint 13: Attachment Preview and Blob Cleanup

## Goal

Close the first attachment follow-on gap after Sprint 11 and Sprint 12 by making stored attachments actionable from the desktop shell and by ensuring deleted attachment blobs do not accumulate forever in the workspace content store.

## Delivered

- Added backend-owned attachment actions that resolve an attachment ID to the managed blob path before launching any OS integration.
- Added shell actions for:
  - opening an attachment in the system default application
  - showing an attachment inside the platform file manager
- Kept the capability decision narrow:
  - no generic shell-open plugin was exposed to the frontend
  - the frontend can only request open/reveal by attachment ID
- Added automatic orphaned-blob cleanup:
  - after attachment deletion
  - during workspace create/open as a consistency sweep
- Preserved content-addressed deduplication semantics by deleting a blob only when no live attachment row still references its SHA-256.
- Added Rust coverage for:
  - shared-blob retention until the last live attachment reference is deleted
  - orphaned-blob pruning from the attachment store
- Added localized attachment action labels in the existing English, French, Spanish, Arabic, Swahili, and Hindi catalogs.

## Validation

- `CARGO_TARGET_DIR=/tmp/900project-s13-attach cargo test --manifest-path src-tauri/Cargo.toml attachment`

## Validation Exceptions

- After the local git-metadata repair that unblocked branch work, frontend validation in this Codex desktop environment was not trustworthy:
- `./scripts/verify-local.sh` stalled in the frontend `pnpm run check` -> `svelte-check --tsconfig ./tsconfig.json` phase without diagnostics, matching the long-running Codex-local Node stall pattern already seen in earlier sprints.
  - `npm exec -- svelte-check --tsconfig ./tsconfig.json` failed with `ERR_INVALID_PACKAGE_CONFIG` inside the local `svelte-check` package
  - `npm exec -- vitest run src/lib/i18n.test.ts` also stayed attached without diagnostics
  - `npm exec -- vite build` again stayed attached without diagnostics
- Because the failure mode was local toolchain integrity plus the already-known Node stall pattern, branch CI remains the authoritative frontend closeout signal for this sprint.

## Follow-on Work

- Inline preview remains out of scope; attachment preview still delegates to the OS default app.
- Import conflict handling is still review-only and does not yet support in-app resolution choices.
- Release-signing automation and CI trigger deduplication remain open workflow follow-ons.
