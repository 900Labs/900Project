# Sprint 3: List and Kanban Workflow

## Goal

Turn the Sprint 2 task console into the first real workflow surface for day-to-day task management.

## What Landed

### Frontend

- Reworked the application shell so the main task area now supports:
  - shared search and filters
  - hierarchical list view
  - Kanban board view
  - selected-task details
  - persisted task movement controls
- Added `src/lib/task-board.ts` to keep task view logic out of the root component.
- Added unit coverage for the board helper logic in `src/lib/task-board.test.ts`.

### Backend

- Extended the practical `TaskUpdateRequest` contract so workflow moves can persist `position`.
- Included task position in task change-log insert payloads.
- Tightened parent validation so a task cannot:
  - parent itself
  - point to a parent in another project

### Documentation

- Added the task list/Kanban architecture note for incoming contributors.
- Updated the repository overview so the current product slice reflects Sprint 3 instead of the Sprint 2 console.
- Recorded Sprint 3 implementation learnings and validation caveats.

## Important Constraints

- Sprint 3 uses button-based, keyboard-reachable task movement instead of full drag/drop.
- Reordering currently replays standard `task_update` mutations instead of a dedicated bulk-reorder endpoint.
- The list view remains non-virtualized for now.
- The Kanban board and list share one task model and one filter state; there is no duplicated client-side task store.

## Validation

Confirmed during Sprint 3:

- `cargo fmt --check --manifest-path src-tauri/Cargo.toml`
- `cargo check --manifest-path src-tauri/Cargo.toml` using an isolated `CARGO_TARGET_DIR`
- `cargo test --manifest-path src-tauri/Cargo.toml` using an isolated `CARGO_TARGET_DIR`

Environment note:

- In the Codex desktop execution environment, `npm run build`, `npm run lint`, and `npm run test` again stalled after process start without producing diagnostics. This behavior matches the existing Node-tooling caveat already documented in the repo. No frontend compiler or test error output was produced before timeout.

## Follow-On Work

Sprint 4 should build on this by adding the read-only Gantt view while keeping the same task contracts and shared project workspace model.
