# Sprint 34: Import Review Focus Filters

## Goal

Speed up large import-conflict reviews by letting maintainers narrow the current queue by entity type and attachment-specific review capabilities, without changing the backend merge contract, reviewed conflict fingerprint rules, or retry payload shape.

## What Changed

- Extended `src/lib/import-conflicts.ts` with a frontend-only focus-filter model on top of the existing `all` / `unresolved` / `selected` queue visibility:
  - entity-type filtering
  - attachment-capability filtering
  - visible-queue counting
  - option builders that keep counts aligned with the current visibility mode
- Added focused regression coverage in `src/lib/import-conflicts.test.ts` for:
  - entity-type option counts
  - attachment-capability option counts
  - selected-only option derivation
  - focused reason-group filtering
- Updated `src/App.svelte` so import review now shows:
  - a focus-filter card above the grouped queue
  - entity-type and attachment-capability selectors with live counts
  - a dedicated empty state when the current queue still has conflicts but the active focus filters hide all of them
  - reason-level apply and clear actions scoped to the current focus-filtered reason slice instead of the full reason bucket
  - automatic focus-filter reset when a new import analysis starts, a retry completes, or the report is cleared
- Added locale coverage and assertions for the new filter copy in `src/lib/i18n.ts` and `src/lib/i18n.test.ts`.
- Extended the post-v1.1 roadmap in `docs/roadmaps/post-v1.1-polish.md` with follow-on scope beyond Sprint 38 so the current polish lane and its next continuation remain explicit for community maintainers.

## Validation

- `./node_modules/.bin/vitest run src/lib/import-conflicts.test.ts src/lib/i18n.test.ts`
- `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json`
- `./node_modules/.bin/eslint src/lib/import-conflicts.ts src/lib/import-conflicts.test.ts src/lib/i18n.ts src/lib/i18n.test.ts`
- `./node_modules/.bin/eslint src/App.svelte src/lib/import-conflicts.ts src/lib/import-conflicts.test.ts src/lib/i18n.ts src/lib/i18n.test.ts`
- `git diff --check`

## Notes

- The focus filters stay derived from the currently reviewed conflict payload and `importResolutionSelections`. They do not create backend review cursors, persisted temporary state, or alternate merge payloads.
- Attachment-capability filters are intentionally limited to affordances the shell already exposes from the reviewed payload:
  - attachment conflicts only
  - local attachment actions
  - incoming attachment actions
  - compare-ready attachment conflicts
  - hybrid-file-resolution-eligible attachment conflicts
- Local targeted ESLint still hits the pre-existing `svelte/require-each-key` baseline in unrelated `src/App.svelte` loops. That lint noise predates Sprint 34 and should be addressed as its own cleanup sprint instead of being folded into this scope.

## Follow-on Work

- Sprint 35 keeps the same reviewed conflict contract and adds handoff export for the selected resolution set plus fingerprint metadata.
- Future import-review polish should keep queue shaping, summaries, and maintainer ergonomics derived from the same explicit selection map instead of introducing hidden backend review state.
