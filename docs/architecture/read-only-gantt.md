# Read-only Gantt Architecture

Sprint 8 extends this foundation with editable schedule bars and dependency rendering. See `docs/architecture/interactive-gantt-and-dependencies.md` for the current interactive model.

## Purpose

Sprint 4 adds the first timeline view without changing the task persistence model or introducing a separate scheduling subsystem.

The read-only Gantt is intended to prove three things:

- the existing task and milestone contracts are enough to render a useful timeline
- shared search and filter state can drive a third workflow view
- custom SVG rendering is viable before interactive dependency editing arrives

## Data Inputs

The Gantt view consumes the same project-scoped data already used by the list and Kanban workspace:

- `TaskSummary[]`
- `MilestoneSummary[]`
- shared task filters

No extra Tauri command was added for Sprint 4.

## Scheduling Rules

- A task is considered scheduled if it has `start_date`, `due_date`, or both.
- If only one of those dates exists, the bar collapses to a one-cell span anchored to the available date.
- If `due_date` is earlier than `start_date`, the renderer normalizes the range rather than trusting the invalid order.
- Milestones render independently from task bars and occupy their own header-adjacent band.

## Timeline Renderer

The timeline math lives in `src/lib/gantt.ts`:

- normalize visible tasks and milestones into scheduled entries
- derive the visible range with one unit of padding on each side
- generate header cells for `day`, `week`, and `month` zoom levels
- compute SVG positions for task bars and milestone markers

The UI layer then consumes that prepared model directly. This keeps date logic testable and keeps `App.svelte` focused on layout and interaction.

## Interaction Model

- The Gantt is read-only in Sprint 4.
- Users can switch between `day`, `week`, and `month` zoom.
- The timeline shares the same project selection, task filters, search state, and selected-task details panel as the list and Kanban views.
- Selecting a row in the left-hand Gantt label column updates the shared selected task state.

## Known Limits

- There is no drag-to-move or drag-to-resize yet.
- There is no dependency rendering yet.
- The view is scroll-based rather than true pointer-pan.
- Unscheduled tasks are omitted from the timeline and counted in a summary note instead.
