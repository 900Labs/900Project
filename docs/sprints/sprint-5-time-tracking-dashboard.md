# Sprint 5: Time Tracking, Dashboard, Templates, and PDF Export

## Goal

Extend the shared offline project/task foundation with durable time tracking, project templates, project-level dashboard metrics, local app settings, and Rust-side PDF export.

## Delivered

- Added seeded project templates for Blank, Software Sprint, and NGO workflows.
- Extended project creation to accept `template_id` and apply starter labels, tasks, and milestones.
- Added local app setting read/write support through `app_settings`.
- Added a single-active-timer workspace flow with start, pause, resume, and stop operations.
- Persisted completed timer sessions as durable `time_entries`.
- Added project dashboard queries for task, milestone, overdue, and tracked-time metrics.
- Added Rust-side PDF project summary export.
- Updated the desktop UI to expose:
  - template-backed project creation
  - project dashboard tiles
  - timer controls
  - recent time entry history
  - settings editing
  - PDF export
- Added backend regression coverage for templates, timer lifecycle, settings, dashboard aggregation, and PDF export.

## Key Files

- `src-tauri/src/db/mod.rs`
- `src-tauri/src/commands.rs`
- `src-tauri/src/models.rs`
- `src-tauri/src/lib.rs`
- `src/lib/api.ts`
- `src/lib/types.ts`
- `src/App.svelte`
- `src/app.css`

## Validation

- `cargo fmt --check --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-s5 cargo check --manifest-path src-tauri/Cargo.toml --locked`
- `CARGO_TARGET_DIR=/tmp/900project-s5 cargo test --manifest-path src-tauri/Cargo.toml --locked`
- Local frontend validation was attempted with `npm run check`, `npm run lint`, and `npm run build`, but each command stalled after printing its startup banner in the Codex desktop environment. CI should be treated as the authoritative frontend signal for this sprint branch.

## Notes

- `timer_state`, `app_settings`, `project_templates`, and `recurring_task_rules` remain local-only tables.
- The first PDF renderer favors deterministic cross-platform output over polished layout complexity.
- Template application is transaction-bound to project creation so starter content cannot partially apply.
