# Time Tracking, Dashboard, and Export Architecture

## Scope

Sprint 5 adds four product slices on top of the existing offline workspace core:

1. Project templates for faster workspace setup.
2. Workspace-local app settings.
3. A single-active-timer flow that writes durable time entries.
4. Rust-rendered PDF project summary export.

These features intentionally share the existing task and project model instead of introducing a second reporting or timer-specific state graph.

## Template Model

- Built-in templates are seeded during migration bootstrap.
- Templates live in the local `project_templates` table and are not part of sync-participating mutation history.
- The current built-ins are:
  - `blank`
  - `software-sprint`
  - `ngo`
- Creating a project with `template_id` applies starter labels, tasks, and milestones inside the same project creation transaction.
- Seeded entities still write `change_log` entries so export/import and future sync have a deterministic history.

## Time Tracking Model

- `timer_state` is local-only and stores at most one active timer per workspace.
- The active timer is keyed to a fixed workspace-local record (`workspace-active`) to make invariants explicit.
- `time_entries` are durable records and participate in project dashboard totals.
- Pause/resume behavior updates `accumulated_ms` locally; stop converts the current timer into a persisted `time_entries` row and clears `timer_state`.
- In the v0.1.6 development build, `time_timer_state` identifies the task and project. The clock adds the current interval since `running_since` to `accumulated_ms`. Paused timers have no current interval. Focus and visibility changes update elapsed time from the clock without repeated workspace reads.
- The active timer stays available across project switches. Its note is a draft until Stop saves the entry. Stop returns the saved entry, so the UI can confirm success even if a subsequent report read fails.

## Dashboard Model

- Dashboard data is query-derived from existing tables rather than stored separately.
- Current metrics:
  - total tasks
  - completed tasks
  - tasks in the In Progress lane
  - unfinished tasks with a due date before the local calendar day
  - milestone count
  - tracked duration in milliseconds
- In the v0.1.6 development build, the roster counts finished tasks and milestones separately across the entire project. Board filters leave those totals unchanged.

## Settings Model

- `app_settings` is local-only key/value storage.
- Settings are intentionally simple for now so later i18n, app lock, and UX preferences can evolve without a premature schema explosion.

## PDF Export Model

- PDF export is implemented in Rust, not through the WebView.
- Sprint 5 introduced a deliberately simple cross-platform PDF summary path.
- Sprint 66 upgrades that path into a shared Rust print-layout engine with two deliberate modes:
  - report-only PDF export for the stable report snapshot path
  - full project PDF pack export with report, task-list, board, and timeline pages
- The engine still stays backend-owned and offline; it does not depend on browser print output or shell-state capture.
- Detailed layout rules now live in [Print-ready PDF layouts](print-ready-pdf-layouts.md).

## Command Surface Added In Sprint 5

- `project_dashboard`
- `template_list`
- `settings_list`
- `settings_upsert`
- `time_timer_state`
- `time_entry_list`
- `time_start`
- `time_pause`
- `time_resume`
- `time_stop`
- `export_project_pdf`

## Follow-on Work

- Recovery dialogs and crash-state messaging need deeper UX refinement.
- Template creation/editing is still static and local; user-authored templates come later.
- Both PDF modes use [bundled fonts and script shaping](print-ready-pdf-layouts.md#multilingual-project-text) for Latin, Arabic and Devanagari project text.
- Timer conflict and merge semantics for future sync/import need to continue treating `timer_state` as local-only while keeping `time_entries` portable.
