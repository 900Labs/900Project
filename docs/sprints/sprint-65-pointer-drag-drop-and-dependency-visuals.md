# Sprint 65: Pointer Drag/Drop And Dependency Visuals

Sprint 65 turns the stable schedule-plus-budget payload from Sprint 63 and Sprint 64 into a faster planning surface without widening the backend mutation model. The goal is to add pointer-driven Kanban movement and clearer Gantt dependency cues while preserving the existing keyboard-first fallback, task ordering semantics, dependency validation, and `change_log` history contract.

## Scope

- keep `Remaining ordered continuation after Sprint 65: Sprint 66` explicit across the roadmap set and sprint note
- add pointer-driven Kanban movement that reuses the existing deterministic `task_update` patch flow instead of creating a second reorder API
- keep pointer drag unavailable whenever board filters or search would hide project tasks from persisted ordering decisions
- enrich Gantt dependency rendering and selection cues from the current dependency type, lag, and critical-path metadata without changing backend dependency semantics
- update maintainer continuity docs, local validation guidance, and `LEARNINGS.md` so Sprint 66 inherits one stable board-and-timeline presentation contract

## Artifacts

- `src/App.svelte`
- `src/App.test.ts`
- `src/app.css`
- `src/lib/task-board.ts`
- `src/lib/task-board.test.ts`
- `src/lib/gantt.ts`
- `src/lib/gantt.test.ts`
- `vitest.config.ts`
- `docs/architecture/task-list-and-kanban.md`
- `docs/architecture/interactive-gantt-and-dependencies.md`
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

Focused validation for this sprint should include:

- `./node_modules/.bin/vitest run src/App.test.ts src/lib/task-board.test.ts src/lib/gantt.test.ts`
- `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json`
- `node --test scripts/maintainers/evidence-freshness.test.js`
- `npm run --silent maintainer:evidence:freshness`
- `./scripts/verify-local.sh`
- `git diff --check`

Validation completed on the healthy clone with:

- `./node_modules/.bin/vitest run src/App.test.ts src/lib/task-board.test.ts src/lib/gantt.test.ts`
- `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json` (`0` errors, with the same 5 pre-existing self-closing `iframe` warnings in `src/App.svelte`)
- `node --test scripts/maintainers/evidence-freshness.test.js`
- `npm run --silent maintainer:evidence:freshness`
- `CARGO_TARGET_DIR=/var/folders/tx/vv_6yygx00j3t0__17dxt9c00000gn/T/900project-verify-13325 ./scripts/verify-local.sh`
- `CARGO_TARGET_DIR=/var/folders/tx/vv_6yygx00j3t0__17dxt9c00000gn/T/900project-verify-65b cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml`
- `git diff --check`

A later `./scripts/verify-local.sh` rerun hit `No space left on device` while creating a fresh Rust target under `/var/folders/.../T` on a nearly full disk. The fix was environmental, not product-level: clean the failed temp target and reuse a previously successful Rust target cache for the unchanged backend surface.

GitHub Actions run `28674218737` for PR `#64` failed before any job started because the repository account hit the GitHub billing or spending-limit gate. The blocked jobs were `Rust` (`85044039142`) and `Frontend` (`85044039148`); `Tauri Smoke` was skipped as a consequence. Treat that run as an external-state exception, not as evidence of a Sprint 65 regression.

## Contract To Preserve

This sprint stays narrow:

- it layers pointer ergonomics on top of the existing keyboard and button movement flows instead of replacing them
- it preserves the current backend task and dependency command surface and does not add a pointer-only mutation path
- it keeps Gantt dependency meaning unchanged so later PDF work can print the same semantics from stable local data

## Contract Delivered

- Kanban pointer drag now reuses the same deterministic `task_update` patch replay path as the existing move buttons.
- Pointer drag is intentionally unavailable whenever search or filters would hide project tasks from persisted ordering decisions.
- Gantt dependency cues now expose selection, type, lag, dash patterns, critical-path emphasis, and dependency-type-correct anchor geometry without changing backend dependency storage or validation.
- Gantt dependency form controls now keep selected predecessor and successor values stable even if later task filters hide one endpoint from the visible timeline slice.
- App-level regression coverage now exercises the real window pointer lifecycle, filtered-board drag guard, and SVG dependency-selection wiring instead of relying on helper-only tests.

## Ordered Carry-Forward

- Sprint 66 should consume the stabilized schedule, budget-actual, board, and timeline presentation semantics from Sprint 63 through Sprint 65 and close the lane with one print-ready Rust PDF layout contract.
