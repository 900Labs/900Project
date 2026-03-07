# Sprint 4: Read-only Gantt

## Goal

Add the first timeline view on top of the existing project/task model without changing the IPC surface or introducing timeline-specific persistence.

## What Landed

### Frontend

- Added a new Gantt mode to the shared task workspace.
- Implemented a custom SVG timeline with:
  - day/week/month zoom
  - task bars from `start_date` and `due_date`
  - milestone markers from milestone due dates
  - shared selection state with the rest of the task workspace
- Added `src/lib/gantt.ts` so timeline math lives outside the root component.
- Added unit coverage for schedule normalization and header generation in `src/lib/gantt.test.ts`.

### Product Behavior

- The list, Kanban, and Gantt views now all operate from the same project-local task dataset.
- Shared search and task filters still apply before data reaches the Gantt renderer.
- Unscheduled tasks are not forced into the timeline; they are counted and surfaced in a summary note instead.

### Documentation

- Added the read-only Gantt architecture note.
- Updated the repository overview so the current product slice now reflects Sprint 4.
- Recorded Sprint 4 learnings for future interactive Gantt work.

## Important Constraints

- Sprint 4 is read-only: no drag-to-move, resize, or dependency editing.
- The timeline is scroll-based rather than true pointer-pan.
- Timeline rendering is currently frontend-derived from existing task and milestone contracts.
- Milestones render in a separate band and do not yet support stacking optimization beyond simple row spacing.

## Validation

Sprint 4 validation is expected to follow the same repo contract:

- `./scripts/verify-local.sh`
- CI frontend checks
- CI Rust checks
- CI Tauri smoke build

Environment note:

- The Codex desktop environment still has an intermittent Node-tooling hang, so Sprint 4 should continue treating CI as the authoritative frontend validation signal when local Node commands stall without diagnostics.

## Follow-On Work

Sprint 5 should keep building on the shared workspace shell with time tracking, dashboard summaries, templates, and offline PDF export rather than fragmenting the UI into isolated feature demos.
