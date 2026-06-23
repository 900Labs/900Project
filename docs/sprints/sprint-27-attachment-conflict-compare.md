# Sprint 27: Attachment Conflict Compare

## Goal

Improve bundle-import attachment review by letting a maintainer compare the local and incoming attachment side by side inside the conflict drawer, while keeping the existing reviewed preview boundary and merge-resolution contract intact.

## Delivered

- Added frontend attachment-conflict compare helpers in `src/lib/attachments.ts` that summarize the current conflict into lightweight review cues:
  - same content
  - rename only
  - task placement only
  - metadata changed
  - content changed
- Added regression coverage in `src/lib/attachments.test.ts` for the compare-summary helper, including the deleted-incoming case where compare mode should stay unavailable.
- Expanded the locale catalog and tests in `src/lib/i18n.ts` and `src/lib/i18n.test.ts` so the compare button and attachment review cues are available across the shipped locales.
- Refactored attachment-conflict preview loading in `src/App.svelte` so:
  - local preview loading is shared between single-preview and compare mode
  - incoming preview loading is shared between single-preview and compare mode
  - compare mode can expand or collapse both panes together
- Added a `Compare versions` action to attachment conflicts that still have both local and incoming metadata available.
- Added side-by-side compare rendering in the conflict drawer with:
  - localized summary guidance
  - changed-field chips derived from `field_diffs`
  - responsive two-column local and incoming preview cards that collapse to one column on narrower screens
- Updated README, architecture docs, sprint notes, and `LEARNINGS.md`.

## Validation

- Passed: `git diff --check`
- Pending CI or a normal terminal:
  - `./node_modules/.bin/vitest run src/lib/attachments.test.ts src/lib/i18n.test.ts`

## Validation Notes

- In this Codex desktop environment, the targeted Vitest command stayed attached with no output until manual termination, matching the earlier local Node-tooling stall family already documented in `LEARNINGS.md`.
- The hung local process was terminated before sprint closeout so no validation processes should remain running.

## Follow-on Work

- Compare mode improves review speed, but the resolution contract is still only `keep_local` or `use_incoming`. Any future attachment-specific merge strategy should stay grounded in the reviewed conflict fingerprint and existing preview boundary.
- Compare cues currently summarize metadata differences, not binary file semantics beyond the existing SHA-256 change signal. Richer media-aware diffs should stay opt-in and backend-reviewed.
