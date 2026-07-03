# Sprint 64: Budget Actuals And Expense Tracking

Sprint 64 extends the post-polish continuation lane from schedule-aware reporting into portable actual-versus-plan money state. The goal is not to turn the app into an accounting integration. The goal is to persist one local expense-entry contract, route category and donor-linked spend through the same offline report and bundle surfaces that Sprint 63 already stabilized, and keep the remaining Sprint 65 through Sprint 66 lane explicit for the next maintainer.

## Scope

- keep `Remaining ordered continuation after Sprint 64: Sprint 65 through Sprint 66` explicit across the roadmap set and sprint note
- add a portable `budget_expense_entries` schema table with reviewed create/delete command coverage
- expose project, category, and donor-linked actual-versus-plan fields on the shared project budget and report snapshots
- carry budget actuals through CSV/report share/PDF-ready snapshot output and `.900proj` export/import without creating a second reporting path
- update compatibility fixtures, maintainer docs, and `LEARNINGS.md` so later additional scopes inherit one stable schedule-plus-budget payload

## Artifacts

- `src-tauri/migrations/0005_budget_actuals.sql`
- `src-tauri/src/models.rs`
- `src-tauri/src/db/mod.rs`
- `src-tauri/src/commands.rs`
- `src-tauri/src/lib.rs`
- `src-tauri/src/compatibility_matrix.rs`
- `src/lib/types.ts`
- `src/lib/api.ts`
- `src/lib/budget.ts`
- `src/lib/budget.test.ts`
- `src/App.svelte`
- `docs/architecture/recurrence-and-budgets.md`
- `docs/architecture/reporting-and-calendar.md`
- `docs/architecture/backup-export-import-and-merge.md`
- `docs/architecture/core-entities-and-search.md`
- `README.md`
- `docs/roadmaps/post-v1.1-polish.md`
- `docs/roadmaps/post-v1.1-execution-plan.md`
- `docs/roadmaps/post-v1.1-implementation-map.md`
- `docs/roadmaps/post-v1.1-additional-scope-plan.md`
- `docs/maintainers/handoff-pack.md`
- `docs/maintainers/ops-kit.md`
- `docs/process/local-validation.md`
- `LEARNINGS.md`

## Validation

Focused validation for this sprint includes:

- `cargo check --manifest-path src-tauri/Cargo.toml`
- `cargo fmt --check --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-sprint64-cargo cargo test --manifest-path src-tauri/Cargo.toml --lib --bins --tests`
- `./node_modules/.bin/vitest run src/lib/budget.test.ts`
- `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json`
- `node --test scripts/maintainers/evidence-freshness.test.js`
- `npm run --silent maintainer:evidence:freshness`
- `git diff --check`

Validation completed on the healthy clone with:

- `cargo check --manifest-path src-tauri/Cargo.toml`
- `cargo fmt --manifest-path src-tauri/Cargo.toml`
- `cargo fmt --check --manifest-path src-tauri/Cargo.toml`
- `./scripts/verify-local.sh`
- `CARGO_TARGET_DIR=/tmp/900project-sprint64-cargo cargo test --manifest-path src-tauri/Cargo.toml --lib --bins --tests`
- `./node_modules/.bin/vitest run src/lib/budget.test.ts src/lib/format.test.ts src/lib/i18n.test.ts`
- `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json` (`0` errors, with the same 5 pre-existing self-closing `iframe` warnings in `src/App.svelte`)
- `node --test scripts/maintainers/evidence-freshness.test.js`
- `npm run --silent maintainer:evidence:freshness`
- `git diff --check`

Reviewer follow-up after implementation fixed four merge-blocking issues:

- imported and merged budget expense rows now reuse the same validation path as local expense creation
- donor-linked actual totals now count only allocation-backed donor names
- report/PDF summary lines now match the existing funded-versus-spent behavior when top-level budget metadata is unset
- bundle export/import now carries deleted budget expense tombstones so expense deletes remain portable across workspaces
- import-review entity labels, `spent_on` field labels, and malformed external dates now fall back safely instead of drifting into raw English or runtime errors

## PR And CI Closeout

- PR: `#63` (`codex/sprint-64-budget-actuals-and-expense-tracking`)
- Local validation passed on the healthy clone, including `./scripts/verify-local.sh`.
- GitHub-hosted CI remained blocked during closeout before any runner steps started because of the account-level billing annotation: `The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings.`
- The maintainer closeout receipt should be refreshed on the final branch head with `npm run maintainer:validation:receipt -- --profile closeout --caveat ci-billing-blocked --output-path artifacts/validation-receipts/closeout.json`.

## Contract Delivered

This sprint stays narrow:

- it adds local expense capture, actual totals, and variance math without introducing invoices, reconciliation, currency conversion, or third-party accounting sync
- it keeps budget actuals portable through `change_log`, bundle export/import, compatibility fixtures, report snapshots, and maintainer handoff artifacts
- it keeps imported expense records on the same validation path as local writes and classifies donor-linked actuals only from live allocation-backed donor names
- it reuses the existing schedule-aware report and export surfaces from Sprint 63 instead of creating a budget-only reporting fork
- it advances the active continuation lane from Sprint 63 to Sprint 64 so the next maintainer inherits an explicit Sprint 65 through Sprint 66 plan

## Ordered Carry-Forward

- Sprint 65 should add pointer drag/drop and richer dependency visuals on top of the existing ordering and dependency contracts, not a second task-mutation model.
- Sprint 66 should consume the stabilized schedule, budget-actual, board, and timeline payloads from Sprint 63 through Sprint 65 and close the lane with one print-ready Rust PDF layout contract.
