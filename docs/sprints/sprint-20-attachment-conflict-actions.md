# Sprint 20: Attachment Conflict Actions

## Goal

Polish the in-app import conflict review flow by localizing backend-authored field keys in the shell and exposing attachment-specific open/reveal actions for live local attachment conflicts, without expanding the Rust conflict payload again.

## Delivered

- Added frontend localization for known conflict diff field labels by mapping the backend `field_diffs[].field` key through the shared locale catalog and falling back to the backend-provided display label only for unknown future keys.
- Expanded the shipped locale coverage for conflict field labels across English, French, Spanish, Arabic, Swahili, and Hindi.
- Added attachment-specific `Open` and `Show in folder` actions inside the import conflict details drawer when the conflicted attachment still exists locally.
- Reused the existing backend-owned attachment open/reveal commands instead of introducing any new generic filesystem capability.
- Updated README, architecture docs, and `LEARNINGS.md` so community contributors can see the current split between Rust-authored conflict payloads and shell-owned localization/actions.

## Validation

- Passed: `git diff --check`
- Mainline verification passed for the already-merged prior sprint while Sprint 20 began:
  - GitHub Actions run `27947012918` on `main` finished green for `Frontend`, `Rust`, and `Tauri Smoke`
- Blocked in this Codex desktop environment:
  - `./node_modules/.bin/vitest run src/lib/i18n.test.ts`
  - `npm exec -- eslint src/App.svelte src/lib/i18n.ts src/lib/i18n.test.ts`
- Pending CI or a normal terminal:
  - `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json`
  - `CARGO_TARGET_DIR=/tmp/900project-cargo-check ./scripts/verify-local.sh`

## Validation Notes

- Both attempted frontend commands stayed attached with no diagnostics until manual termination. No validation processes were left running afterward.
- This sprint did not change Rust code, so the local blocker is confined to frontend/tooling verification in the current Codex desktop environment.

## Follow-on Work

- Inline attachment preview inside the conflict drawer is still out of scope. The current flow deliberately delegates preview/open to the OS through the existing backend attachment commands.
- Delete-vs-edit attachment conflicts still need a richer incoming-side inspection and reassignment story when the local attachment row is already gone.
- Conflict values that are intentionally raw IDs, hashes, timestamps, or enum codes may still need future presentation polish even though the field labels are now localized.
