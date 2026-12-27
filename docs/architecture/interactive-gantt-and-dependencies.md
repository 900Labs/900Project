# Interactive Gantt and Dependencies

Sprint 8 extends the read-only Gantt foundation into an editable scheduling surface.

## Scope

- Drag task bars to move schedules.
- Drag either bar handle to resize schedules.
- Render task dependency lines from `task_dependencies`.
- Author and delete dependencies through explicit Tauri commands.
- Highlight a computed critical path across scheduled tasks.
- Fit the timeline to the matching tasks and all dated project milestones.

## Data Contracts

The interactive timeline continues to use the same task and milestone entities from earlier sprints and adds one project-scoped dependency contract:

- `TaskSummary[]`
- `MilestoneSummary[]`
- `TaskDependencySummary[]`

The backend surface now includes:

- `dependency_list(project_id)`
- `dependency_create(request)`
- `dependency_delete(dependency_id)`

## Scheduling Interaction Model

In the v0.1.6 development build, dated milestones can form a timeline by themselves. Row labels stay beside the bars as the time axis scrolls. A scale requiring more than 120 columns groups consecutive units. Grouped views disable drag and resize to prevent ambiguous date changes. Select a row and use **Edit task** to enter precise dates.

- If only one task date exists, the Gantt treats the task as a one-day bar until the user resizes it.
- Dragging the bar body shifts both `start_date` and `due_date`.
- Dragging the left handle changes only `start_date`.
- Dragging the right handle changes only `due_date`.
- Changes are persisted through the existing `task_update` path so `change_log` behavior stays consistent with the rest of the task model.

## Dependency Model

- Dependencies are stored in `task_dependencies`.
- The first interactive slice supports creating and deleting dependency rows directly from the project workspace.
- Backend validation rejects:
  - self-dependencies
  - cross-project dependencies
  - duplicate live dependency rows
  - unsupported dependency types

Current supported stored types:

- `finish_to_start`
- `start_to_start`
- `finish_to_finish`
- `start_to_finish`

## Critical Path

- Critical-path calculation currently operates on the scheduled subset of visible tasks.
- The helper derives a DAG from visible dependency edges and walks the longest path by accumulated duration.
- If the dependency graph contains a cycle, the helper intentionally returns no critical-path highlighting instead of pretending the result is valid.

## Renderer Boundaries

The timeline helper in `src/lib/gantt.ts` now owns:

- zoom width selection
- zoom-to-fit recommendation
- dependency line geometry, including start/start and finish/finish anchor selection from the stored dependency type
- dependency visual metadata such as type codes, lag labels, and dash patterns
- drag date adjustments
- critical-path derivation

The Svelte layer remains responsible for:

- pointer event wiring
- project/task selection
- dependency form controls, including keeping selected dependency endpoints editable even when task filters hide one side of the selected link
- dependency selection cues, accessible labels, and summary display
- persisting changed tasks and dependency rows

## Known Limits

- Dependency authoring is form-based; there is no direct line-drawing interaction yet.
- Dependency cues use localized labels for type and lag. The stored dependency codes remain unchanged.
- Critical-path analysis is intentionally local to the visible schedule and does not yet account for milestones or budget/resource constraints.
