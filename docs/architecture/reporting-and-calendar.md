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
  - budget totals relevant to reporting, including actual spend and variance
  - burndown points
  - burnup points
  - weekly velocity buckets
  - schedule assumptions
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
- Available capacity is now derived from one persisted project work calendar plus optional per-member capacity overrides.
- A work calendar stores:
  - Monday-based working weekdays (`0` through `6`)
  - explicit holiday ISO dates
  - default daily capacity minutes
- Capacity profiles store project-local per-member daily capacity minutes and optional notes.
- Members with logged time but no member assignment are still surfaced as `Unassigned` with tracked time and zero modeled capacity.
- Members with capacity overrides but no tracked time still appear in utilization with `0` tracked minutes so the report can explain which rules were in effect.

## Work Calendar Model

- Sprint 63 persists schedule assumptions in dedicated tables instead of hiding them in frontend state or app settings.
- One live `project_work_calendars` row is allowed per project.
- `project_capacity_profiles` rows are unique per `(project_id, member_id)` and use deterministic IDs so bundle import and future sync treat each override as one logical entity.
- The report snapshot carries:
  - the current work calendar
  - per-member capacity profiles
  - the trailing 28-day utilization window boundaries
  - the derived working-day count for that window
  - the holiday dates that fall inside that window

This keeps the schedule contract portable through bundle export/import and visible in offline report artifacts.

## Calendar View Model

- The month view is built in the frontend from the same task and milestone payloads already used by list, Kanban, and Gantt.
- Task start dates and due dates are rendered as separate events.
- Milestones render as dated milestone events.
- Shared task filters still apply, so the calendar stays aligned with the same visible task subset as the other workflow views.
- The month grid now also marks non-working days and configured holidays from the persisted project work calendar.

In the v0.1.6 development build, the month heading and grid stay visible even when there are no events. Navigation to the next or previous scheduled month uses dates on matching tasks and all project milestones. Today uses the local calendar day. The same date boundary determines whether unfinished work is overdue or upcoming.

## Export Model

- `report_project_csv_export` writes a local CSV file containing multiple sections:
  - summary
  - budget categories
  - budget allocations
  - budget expenses
  - schedule
  - capacity profiles
  - burndown
  - burnup
  - velocity
  - utilization
  - calendar
  - WhatsApp share text
- `report_project_pdf_export` now produces the report-only PDF from the shared Rust print-layout engine and the current report snapshot.
- `export_project_pdf` now produces the full project PDF pack from that same report snapshot plus the live task, dependency, milestone, and team-member records already used by the app.
- No network calls or browser print pipeline are required.

## Command Surface Added In Sprint 10

- `report_project_snapshot`
- `report_project_csv_export`
- `report_project_pdf_export`

## Command Surface Added In Sprint 63

- `project_schedule_summary`
- `project_work_calendar_upsert`
- `project_capacity_profile_upsert`
- `project_capacity_profile_delete`

## Sprint 64 Extension: Budget Actuals

- Sprint 64 keeps budget reporting on the same on-demand report snapshot instead of creating a second ledger or export-only budget model.
- `ProjectBudgetSnapshot` now carries:
  - project-level actual spend
  - donor-linked versus unlinked actual totals
  - budget and funding variance values
  - per-category actuals, variance, and expense counts
  - the exported expense-entry list itself
- The WhatsApp summary, CSV output, and Rust-rendered PDF report all consume that same snapshot so budget actual evidence stays portable and reviewable offline.
- Donor-linked actual totals are computed from allocation-backed donor names. Expense rows with unmatched donor strings still render as expenses, but they remain part of the unlinked actual total.
- Report exports still surface funded-versus-spent and funding variance data even when a project has no top-level `budget_amount` or `budget_currency` configured.

## Sprint 66 Extension: Print-Ready PDF Packs

- Sprint 66 keeps report facts on the existing `ProjectReportSnapshot` contract rather than recalculating them inside a second print-only model.
- The full project PDF pack layers task-list, board, and timeline pages on top of that snapshot by deriving from existing persisted task, dependency, milestone, and team-member records.
- The report-only PDF and the full project pack now share one backend print-layout engine and one offline rendering philosophy.

## Known Limits

- Sprint boundaries are still inferred from existing task history; there is no dedicated sprint entity yet.
- Work calendars are project-wide. Sprint 63 does not add per-day member exceptions or multiple named calendars inside one project.
- The calendar is month-based and local-only. External calendar sync is not part of this product slice.
- Budget actuals remain local planning evidence. Sprint 64 does not introduce invoices, currency conversion, reconciliation, or third-party accounting sync.
