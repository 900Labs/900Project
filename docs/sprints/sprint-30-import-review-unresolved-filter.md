# Sprint 30: Import Review Unresolved Filter

## Goal

Make large bundle-import conflict sets easier to review by letting the shell focus on unresolved conflicts first, while preserving the existing explicit per-conflict resolution payload and the backend-owned reviewed conflict fingerprint checks.

## Delivered

- Extended `src/lib/import-conflicts.ts` so grouped import-review sections now derive:
  - visible conflict count
  - total conflict count
  - resolved conflict count
  - unresolved conflict count
  - visible hybrid-eligible attachment count
- Added unresolved-only filtering driven directly from `importResolutionSelections`, so already-selected conflicts can drop out of the active queue without changing the final retry payload.
- Updated `src/App.svelte` with:
  - an `Unresolved only` / `All conflicts` review toggle
  - an empty-state handoff when every conflict already has a selection
  - per-group unresolved and selected progress messaging
  - visible-versus-total group count chips in unresolved-only mode
- Added locale coverage and regression assertions for the new review-filter copy.
- Updated README, architecture docs, sprint notes, and `LEARNINGS.md`.

## Validation

- Local frontend validation hit the known no-output stall on:
  - `./node_modules/.bin/vitest run src/lib/import-conflicts.test.ts src/lib/i18n.test.ts`
- Local Git mechanical validation hit the same silent-shell pattern on:
  - `git diff --check`

## Validation Notes

- Sprint 30 started after PR #28 merged, after the matching post-merge `main` run had already cleared `Frontend`, and while the post-merge `Rust` job still reported `status: in_progress`, `step: Cargo check`, and a stale `updatedAt: 2026-06-23T19:13:35Z`. The branch-start exception was recorded here instead of blocking the repo indefinitely on stale GitHub metadata.
- That same post-merge `main` run later recovered normally: `Rust` completed successfully at `2026-06-23T19:22:03Z`, and `Tauri Smoke` continued afterward.
- The targeted local Vitest process and the local `git diff --check` process were both terminated after repeating the same silent no-output pattern in this Codex desktop shell. No stronger local frontend or Git-mechanical result was available from this shell session.

## Follow-on Work

- Unresolved-first filtering improves review throughput, but it intentionally stays frontend-derived. It does not create a backend-side review session or cursor.
- Future post-v1.1 merge work should still decide carefully whether any additional convenience belongs in the reviewed resolution model or would be safer as explicit post-import repair flows.
