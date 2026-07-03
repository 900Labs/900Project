# Print-Ready PDF Layouts

Sprint 66 upgrades the original summary-only Rust PDF export into a shared print layout system that can produce either a report-only PDF or a full project PDF pack.

## Scope

- Keep PDF rendering backend-owned in Rust.
- Reuse the existing local project, report, task, dependency, milestone, and team-member records.
- Export two deliberate modes on one engine:
  - `report_project_pdf_export`
    - report-only PDF from the stable report snapshot
  - `export_project_pdf`
    - full project PDF pack with report, task-list, board, and timeline pages
- Keep output deterministic and offline.

## Source Contracts

The PDF engine does not persist a second print-only model. It derives its pages from the same maintained contracts already used elsewhere:

- `ProjectReportSnapshot`
  - dashboard totals
  - budget actuals and variance
  - schedule assumptions
  - utilization
  - calendar events
- `TaskSummary[]`
  - ordered task-list and board content
- `TaskDependencySummary[]`
  - timeline dependency semantics
- `MilestoneSummary[]`
  - printed timeline milestone markers
- `TeamMemberSummary[]`
  - assignee labels for printed task/list surfaces

## Layout Model

The renderer now owns:

- page creation and multi-page serialization
- portrait and landscape page variants
- shared print theme tokens
  - title, heading, body, and muted text styles
  - section cards and borders
  - status colors for task and board surfaces
- predictable pagination for:
  - report summary pages
  - ordered task-list pages
  - board continuation pages
  - timeline continuation pages

## Output Modes

### Report PDF

The report-only mode keeps the existing snapshot boundary and renders:

- a cover page
- paginated report summary pages derived from the current report snapshot lines

### Project PDF Pack

The full project pack renders:

- the same cover and report summary pages
- ordered task-list pages from persisted task positions
- board pages grouped by the live task status model
- timeline pages derived from scheduled tasks, milestones, and dependencies

## Board And Timeline Derivation

- Printed task lists use the same persisted task ordering contract as list and board views.
- Printed board pages group tasks by status without inventing a second reorder model.
- Printed timeline pages derive schedule spans from the same local task start/due-date contract used by the live Gantt surface.
- Due-date-only tasks are still treated as scheduled in print; the renderer normalizes a missing start or due date to the available side instead of dropping the task from the timeline.
- Milestone-only projects still emit timeline pages, and milestone rows paginate instead of silently truncating after a fixed preview count.
- Dependency lines stay derived from stored dependency type semantics rather than from UI-only drag state.

## Known Limits

- The Sprint 66 engine is presentation-ready, but it still uses built-in PDF base fonts. It does not yet embed a custom multilingual font pack for arbitrary user-entered non-Latin text.
- To keep generated PDFs byte-safe with base fonts, the renderer normalizes emitted text to an ASCII-safe fallback. Unsupported glyphs degrade until a real embedded font pack lands.
- Timeline pages print current dependency semantics and scheduled tasks, but they do not attempt to mirror every interactive shell cue from the live Gantt surface.
- The renderer is intentionally deterministic and offline; it does not depend on browser print output, screenshots, or WebView capture.
