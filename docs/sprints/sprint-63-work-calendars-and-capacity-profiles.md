# Sprint 63: Work Calendars And Capacity Profiles

Sprint 63 starts the next product-facing slice in the ordered additional-scope lane by replacing the last fixed reporting assumptions with portable schedule state. The goal is not to introduce cloud scheduling or a second reporting model. The goal is to persist one project-local work calendar plus optional per-member capacity overrides, route that contract through report snapshots and bundle transfer, and keep the remaining Sprint 64 through Sprint 66 lane explicit for the next maintainer.

## Scope

- keep `Remaining ordered continuation after Sprint 63: Sprint 64 through Sprint 66` explicit across the roadmap set and sprint note
- add portable `project_work_calendars` and `project_capacity_profiles` schema tables with deterministic IDs and change-log coverage
- make project report snapshots, CSV output, and the month calendar consume the same persisted working-day, holiday, and capacity assumptions
- expose reviewed Tauri commands and Svelte controls for saving one project work calendar and per-member capacity overrides
- update export/import payloads, roadmap continuity, and `LEARNINGS.md` so later additional scopes build on the same schedule contract instead of fixed report defaults

## Artifacts

- `src-tauri/migrations/0004_work_calendars.sql`
- `src-tauri/src/models.rs`
- `src-tauri/src/db/mod.rs`
- `src-tauri/src/commands.rs`
- `src-tauri/src/lib.rs`
- `src-tauri/src/compatibility_matrix.rs`
- `src/lib/types.ts`
- `src/lib/api.ts`
- `src/lib/calendar.ts`
- `src/lib/calendar.test.ts`
- `src/lib/schedule.ts`
- `src/lib/schedule.test.ts`
- `src/App.svelte`
- `src/app.css`
- `docs/architecture/reporting-and-calendar.md`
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

- `CARGO_TARGET_DIR=/tmp/900project-sprint63-cargo cargo test --manifest-path src-tauri/Cargo.toml --lib --bins --tests`
- `./node_modules/.bin/vitest run src/lib/schedule.test.ts src/lib/calendar.test.ts`
- `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json`
- `node --test scripts/maintainers/evidence-freshness.test.js`
- `npm run maintainer:evidence:freshness`
- `git diff --check`

Validation completed on the healthy clone with:

- `CARGO_TARGET_DIR=/tmp/900project-sprint63-cargo cargo test --manifest-path src-tauri/Cargo.toml --lib --bins --tests`
- `./node_modules/.bin/vitest run src/lib/schedule.test.ts src/lib/calendar.test.ts`
- `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json` (`0` errors, with the same 5 pre-existing self-closing `iframe` warnings in `src/App.svelte`)
- `node --test scripts/maintainers/evidence-freshness.test.js`
- `npm run --silent maintainer:evidence:freshness`
- `git diff --check`

Reviewer follow-up after PR creation fixed one merge-blocking UI drift:

- the initial `buildCalendarMonth(...)` construction in `src/App.svelte` now uses the same persisted work-calendar source as the reactive rebuild path, so first render and subsequent updates both honor the Sprint 63 schedule contract

## PR And CI Closeout

- PR: `#62` (`codex/sprint-63-work-calendars-and-capacity-profiles`)
- Commit: `305de57053586ab6e4edb75d15f79d7154dc893c`
- GitHub Actions run: `28666698427`
- Check-run IDs:
  - `Frontend`: `85020086635`
  - `Rust`: `85020086616`
  - `Tauri Smoke`: `85020096733` (`skipping`)
- CI result:
  - local validation passed
  - GitHub-hosted CI failed before any runner steps started with the account-level billing annotation: `The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings.`

## Ordered Carry-Forward

- Sprint 64 should extend the same report snapshot, CSV, PDF, and bundle-transfer surfaces with expense actuals and variance data instead of creating a budget-only export path.
- Sprint 65 should keep direct-manipulation work layered on the existing ordering, dependency, and `change_log` contracts after the schedule and reporting payloads settle.
- Sprint 66 should consume the stabilized schedule, budget-actual, board, and timeline payloads from Sprint 63 through Sprint 65 and close the lane with one print-ready Rust PDF layout contract.

## Contract Delivered

This sprint stays narrow:

- it does not add external calendar sync, locale-specific hosted holiday feeds, or cloud scheduling dependencies
- it makes working weekdays, holiday dates, and daily capacity assumptions portable and explainable from local data alone
- it keeps bundle transfer, compatibility handling, and maintainer continuity docs aligned with the new schedule model
- it advances the active continuation lane from Sprint 62 to Sprint 63 so the next maintainer inherits an explicit Sprint 64 through Sprint 66 plan instead of fixed report assumptions hidden in old docs
