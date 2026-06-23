# Sprint 32: Import Review Selected Filter

## Goal

Add a selected-only import review mode so maintainers can inspect exactly which conflicts currently contribute to the pending retry payload, without changing the backend merge contract or introducing persisted review-session state.

## Delivered

- Extended `src/lib/import-conflicts.ts` so grouped import conflicts can now derive three visibility modes from the same selection map:
  - all conflicts
  - unresolved conflicts only
  - selected conflicts only
- Added regression coverage in `src/lib/import-conflicts.test.ts` for the new selected-only queue behavior.
- Updated `src/App.svelte` so the import drawer now exposes:
  - a `Selected only` queue toggle alongside the existing `Unresolved only` and `All conflicts` views
  - a selected-only empty state that directs reviewers back to the unresolved or full queue when nothing has been chosen yet
  - visible-versus-total reason-group counts in every filtered queue mode
  - selected-only group toolbars that keep clear/reset actions available while hiding reason-level bulk apply controls that would affect hidden conflicts
- Added locale coverage and assertions for the selected-only queue copy in `src/lib/i18n.ts` and `src/lib/i18n.test.ts`.
- Updated README, architecture docs, sprint notes, and `LEARNINGS.md`.

## Validation

- Passed:
  - `git diff --check -- LEARNINGS.md README.md docs/architecture/attachments-and-globalization.md docs/architecture/backup-export-import-and-merge.md docs/architecture/overview.md docs/sprints/sprint-32-import-review-selected-filter.md src/App.svelte src/lib/i18n.test.ts src/lib/i18n.ts src/lib/import-conflicts.test.ts src/lib/import-conflicts.ts`
  - `rg -n "/Users/samirusani/Desktop/Codex/900Labs/900Project|\[.*\]\(/Users/" README.md LEARNINGS.md docs src || true`
- Stalled locally with no output until manual interruption:
  - `./node_modules/.bin/vitest run src/lib/import-conflicts.test.ts src/lib/i18n.test.ts`
  - `./node_modules/.bin/eslint src/App.svelte src/lib/import-conflicts.ts src/lib/import-conflicts.test.ts src/lib/i18n.ts src/lib/i18n.test.ts`

## Validation Notes

- Sprint 32 started after Sprint 31 PR `#30` was confirmed `MERGED` at `2026-06-23T20:56:52Z` and after the PR checks for `Frontend`, `Rust`, and `Tauri Smoke` were all green on the merged branch head `6f83919e432606ab355c3ec6e1fca9c97f462694`.
- In this Codex desktop shell, `git fetch origin main` hung without output while local `main` remained stale at `6c5622f`. Instead of blocking the sprint on transport state, Sprint 32 branched from the already-checked-out Sprint 31 head after verifying:
  - the Sprint 31 branch tree SHA and the merged `main` tree SHA were both `bcfc552f5f7180ec261f11be8655c45edc3bdc48`
  - the merged PR metadata still pointed at the same Sprint 31 head commit
- The matching post-merge `main` run `28056526256` later finished fully green with `Frontend`, `Rust`, and `Tauri Smoke` all successful. `Tauri Smoke` completed at `2026-06-23T21:17:42Z`.
- The direct local-bin frontend validators reproduced the repo's known silent-start behavior on this machine. Record the exact commands instead of pretending they passed or blaming the sprint code without a normal-terminal or CI rerun.

## Follow-on Work

- Selected-only review keeps the import queue auditable, but it still stays entirely frontend-derived. There is still no backend review session, partial-write merge mode, or persisted per-user review cursor.
- If future post-v1.1 merge work adds richer repair workflows, keep deciding carefully whether they belong in the reviewed resolution payload or should remain explicit post-import fixes.
