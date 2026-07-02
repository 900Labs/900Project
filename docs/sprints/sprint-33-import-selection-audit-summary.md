# Sprint 33: Import Selection Audit Summary

## Goal

Extend the selected-only import review flow so maintainers can audit the pending retry payload faster, without changing the backend merge contract or introducing any review-session state on the Rust side.

## What Changed

- Added `summarizeSelectedResolutionStrategies(...)` in `src/lib/import-resolutions.ts` so the shell can summarize selected retry actions by strategy from the same helper path that already builds the backend retry payload.
- Added regression coverage in `src/lib/import-resolutions.test.ts` for the stable strategy summary order.
- Updated `src/App.svelte` so import review now shows:
  - strategy summary chips for the pending retry payload
  - per-conflict selected-action badges that stay visible while scanning grouped or selected-only queues
- Updated `src/app.css` with a dedicated audit-summary card style that stays visually aligned with the existing conflict-review surfaces.
- Added locale coverage and assertions for the audit-summary copy in `src/lib/i18n.ts` and `src/lib/i18n.test.ts`.
- Added a new post-v1.1 roadmap at `docs/roadmaps/post-v1.1-polish.md` so follow-on polish work is explicit for community maintainers instead of living only in chat history.

## Validation

- `npm exec --yes pnpm@10.6.2 install --frozen-lockfile`
- `./node_modules/.bin/vitest run src/lib/import-resolutions.test.ts src/lib/i18n.test.ts`
- `./node_modules/.bin/eslint src/lib/import-resolutions.ts src/lib/import-resolutions.test.ts src/lib/i18n.ts src/lib/i18n.test.ts`
- `CARGO_TARGET_DIR=/tmp/900project-postpolish-cargo ./scripts/verify-local.sh`
- `git diff --check`

## Notes

- This sprint was executed from a healthy temp clone because the primary checkout's Git metadata at the original workspace path was not safe to branch from. The working tree content remained usable for reading, but sprint execution moved to the clean clone instead of attempting in-place Git repair.
- `svelte-check` and `vite build` still emit the existing self-closing `<iframe />` warnings from `src/App.svelte`. They remain non-blocking baseline warnings and were not introduced by Sprint 33.

## Follow-on Work

- Sprint 34 keeps the same reviewed retry payload model and focuses next on maintainer-side filtering for large import-conflict sets.
- Future import-review polish should continue to derive summary and filtering behavior from the same explicit selection map instead of introducing temporary backend state.
