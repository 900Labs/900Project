# Sprint 10: Reporting and Calendar

## Scope Delivered

- Added backend-generated `ProjectReportSnapshot` payloads for burndown, burnup, weekly velocity, 28-day utilization, calendar events, and WhatsApp-ready project summaries.
- Added offline CSV export and richer Rust PDF report output.
- Added a month calendar view in the frontend driven by existing task and milestone dates plus shared task filters.
- Added frontend report presentation for burndown, burnup, velocity, utilization, upcoming dated events, and WhatsApp share preview.

## Backend Notes

- Trend reporting reconstructs scope and completion history from `change_log` task events instead of introducing new mutable reporting columns.
- Velocity is grouped by the final completion week of tasks that are still `done`.
- Utilization uses a fixed rolling 28-day window and weekday `8h/day` capacity assumption because the current schema does not yet model working calendars.
- The CSV export is a multi-section local artifact rather than a second bundle/export format.

## Frontend Notes

- The new calendar view stays on the shared task model instead of inventing a calendar-only backend command.
- Task start dates and due dates are rendered as separate event pills so the month grid remains readable.
- Report charts are intentionally lightweight SVG trend lines rather than a third-party charting dependency.

## Validation

- `cargo fmt --check --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-s10-check cargo check --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-s10-test cargo test --manifest-path src-tauri/Cargo.toml`

## Validation Exception

- In the Codex desktop execution environment, `npm exec tsc -- -p tsconfig.json --noEmit` again stalled with no diagnostics and required manual interruption. Treat GitHub CI or a normal terminal session as the authoritative frontend validation source for this sprint.
