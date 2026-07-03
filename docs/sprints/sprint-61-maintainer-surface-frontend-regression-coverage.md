# Sprint 61: Maintainer-Surface Frontend Regression Coverage

Sprint 61 follows the lane reset from Sprint 60 with one narrow goal: prove the maintainer-facing transfer and integrity surfaces through focused frontend coverage instead of relying mostly on broad shell typecheck and build coverage. The sprint does not add new runtime commands or new handoff artifact families. It extracts only the minimal pure helpers needed to make the existing UI contract testable and reviewable.

## Scope

- keep `Remaining ordered continuation after Sprint 61: Sprint 62 through Sprint 66` explicit across the roadmap set and sprint note
- add a small `src/lib/maintainer-panel.ts` helper module for transfer-panel and integrity-panel path, formatting, and repair-availability rules
- cover support-bundle output-path validation and suggestion behavior directly in focused frontend tests
- cover import-review handoff output-path derivation and suggestion preservation directly in focused frontend tests
- cover workspace-integrity audit finding formatting, evidence summarization, and orphan-blob repair availability through focused frontend tests
- update `README.md`, maintainer continuity docs, local-validation notes, and `LEARNINGS.md` so the active additional-scope lane stays truthful for community maintainers

## Artifacts

- `src/App.svelte`
- `src/lib/maintainer-panel.ts`
- `src/lib/maintainer-panel.test.ts`
- `src/lib/file-dialog.test.ts`
- `README.md`
- `docs/roadmaps/post-v1.1-polish.md`
- `docs/roadmaps/post-v1.1-execution-plan.md`
- `docs/roadmaps/post-v1.1-implementation-map.md`
- `docs/roadmaps/post-v1.1-additional-scope-plan.md`
- `docs/maintainers/handoff-pack.md`
- `docs/maintainers/ops-kit.md`
- `docs/process/local-validation.md`
- `scripts/maintainers/evidence-freshness.js`
- `scripts/maintainers/evidence-freshness.test.js`
- `LEARNINGS.md`

## Validation

Focused validation should include:

- `./node_modules/.bin/vitest run src/lib/maintainer-panel.test.ts src/lib/file-dialog.test.ts`
- `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json`
- `./node_modules/.bin/eslint src/lib/maintainer-panel.ts src/lib/maintainer-panel.test.ts src/lib/file-dialog.test.ts`
- `node --test scripts/maintainers/evidence-freshness.test.js`
- `npm run maintainer:evidence:freshness`
- `git diff --check`

Validation completed on the healthy clone with:

- `./node_modules/.bin/vitest run src/lib/maintainer-panel.test.ts src/lib/file-dialog.test.ts`
- `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json`
- `./node_modules/.bin/eslint src/lib/maintainer-panel.ts src/lib/maintainer-panel.test.ts src/lib/file-dialog.test.ts`
- `node --test scripts/maintainers/evidence-freshness.test.js`
- `npm run --silent maintainer:evidence:freshness`
- `git diff --check`

PR and CI closeout:

- PR: `#60` (`codex/sprint-61-maintainer-surface-frontend-regression-coverage`)
- latest PR CI run: `28662968728`
- `Frontend` and `Rust` failed before runner startup
- `Tauri Smoke` was skipped
- GitHub annotation on both failed checks: `The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings`
- closeout interpretation: the local validation above is the authoritative Sprint 61 proof surface; the PR CI failure is the same external-state billing blocker already seen earlier in this continuation lane, not a repo regression

## Contract Delivered

This sprint stays narrow:

- it does not add new backend authority, issue-kit behavior, or review-dossier behavior
- it proves the existing support-bundle export, import-review handoff, and integrity-audit UI affordances through focused helper coverage
- it keeps the active continuation lane explicit for maintainers by moving the public status from Sprint 60 to Sprint 61 in the repo docs and drift guard
