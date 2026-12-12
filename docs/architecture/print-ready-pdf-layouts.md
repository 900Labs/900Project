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

## Multilingual project text

Both export modes use the same Rust text layout and PDF engine. Parley shapes
the text and orders mixed left-to-right and right-to-left runs. Krilla embeds
subsets of the [bundled fonts](../../src-tauri/src/pdf/fonts/README.md) with
Unicode mappings. Layout uses the shaped glyph widths, including for wrapping
and fitting text in narrow cards.

On both covers, a project name can use two lines. The renderer measures the
visible lines and leaves space between them and the subtitle. In the task
list, the tallest cell sets the row height. A wrapped task or assignee can
therefore move the whole row to the next page, where the column headings
repeat. Cells keep their two-line limit and show an ellipsis for longer text.

The regular and bold faces cover Latin text including French and Spanish
accents, Arabic and Devanagari for Hindi. No system font installation or network
access is required. The change preserves user-entered text in the six interface
languages. Report headings and the page layout remain in English.

## Known Limits

- Coverage is limited to the bundled fonts. Other scripts and emoji can have missing glyphs. Text selection and extraction order for mixed scripts can vary by PDF viewer.
- Timeline pages print current dependency semantics and scheduled tasks, but they do not attempt to mirror every interactive shell cue from the live Gantt surface.
- The renderer is intentionally deterministic and offline; it does not depend on browser print output, screenshots, or WebView capture.
