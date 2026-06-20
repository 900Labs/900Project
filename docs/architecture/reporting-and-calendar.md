# Reporting and Calendar Architecture

## Scope

Sprint 10 adds four user-facing capabilities on top of the existing offline task, milestone, time-entry, and budget model:

1. Burndown and burnup reporting.
2. Weekly velocity and rolling utilization reporting.
3. A month calendar view derived from task and milestone dates.
4. Offline CSV/PDF report export plus WhatsApp-ready share text.

The implementation deliberately avoids adding a second reporting database or background sync service. Reports are rebuilt from local persisted data each time they are requested.

## Report Snapshot Model

- The frontend requests `report_project_snapshot` from Rust.
- The backend derives one `ProjectReportSnapshot` payload containing:
  - dashboard totals
  - budget totals relevant to reporting
  - burndown points
  - burnup points
  - weekly velocity buckets
  - utilization summaries
  - calendar events
  - WhatsApp-ready summary text
- The snapshot is computed on demand from local tables and `change_log`, not cached in a separate report table.

## Burndown and Burnup

- Trend reconstruction is driven by `change_log` entries for `tasks`.
- Scope is increased by task inserts and reduced by task deletes.
- Completion is increased when a task transitions into `done` and reduced when it is reopened or deleted while complete.
- The resulting series is grouped by UTC mutation date so export/import and cross-device replay stay deterministic.

This design is intentionally more conservative than adding mutable `completed_at` columns before the broader sync/export model is finished.

## Velocity

- Velocity is reported in weekly buckets.
- Buckets are derived from the final completion week of tasks whose current state is still `done`.
- Estimated minutes at the time of the final completion transition are retained for the bucket total.

This avoids overcounting reopened work while still giving a stable offline throughput signal.

## Utilization

- Utilization is derived from `time_entries`, not from UI session state.
- The current report window is the trailing 28 days ending on report generation.
- Available capacity is modeled as weekday-only `8 hours/day` per member.
- Members with logged time but no active member assignment are surfaced as `Unassigned` with tracked time and zero modeled capacity.

These assumptions are explicit because the product does not yet model custom work calendars, holidays, or role-specific capacity rules.

## Calendar View Model

- The month view is built in the frontend from the same task and milestone payloads already used by list, Kanban, and Gantt.
- Task start dates and due dates are rendered as separate events.
- Milestones render as dated milestone events.
- Shared task filters still apply, so the calendar stays aligned with the same visible task subset as the other workflow views.

Using discrete dated events instead of span rendering keeps the month grid understandable and avoids duplicating Gantt behavior.

## Export Model

- `report_project_csv_export` writes a local CSV file containing multiple sections:
  - summary
  - burndown
  - burnup
  - velocity
  - utilization
  - calendar
  - WhatsApp share text
- `export_project_pdf` and `report_project_pdf_export` both produce Rust-rendered PDF output using the same report snapshot foundation.
- No network calls or browser print pipeline are required.

## Command Surface Added In Sprint 10

- `report_project_snapshot`
- `report_project_csv_export`
- `report_project_pdf_export`

## Known Limits

- Sprint boundaries are still inferred from existing task history; there is no dedicated sprint entity yet.
- Utilization assumptions are intentionally simple until working-calendar modeling exists.
- The calendar is month-based and local-only. External calendar sync is not part of this product slice.
