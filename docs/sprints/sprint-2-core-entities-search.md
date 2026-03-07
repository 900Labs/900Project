# Sprint 2: Core Entities and Search

## Goal

Land the first real product domain slice on top of the Sprint 1 workspace foundation:

- projects
- hierarchical tasks
- FTS-backed task search
- team members
- labels
- milestones

## What Landed

### Backend

- Expanded the Rust model contracts for project updates, task search, task updates, team members, labels, and milestones.
- Added Tauri commands for project archive/delete, task tree/search/update/delete, and supporting entity CRUD.
- Implemented database services for:
  - project lifecycle
  - task hierarchy queries
  - FTS search
  - team member CRUD
  - label CRUD
  - milestone CRUD
- Preserved append-only `change_log` writes for sync-participating mutations.
- Added backend tests covering the Sprint 2 entity flow.

### Frontend

- Replaced the placeholder shell with a working foundation UI that can:
  - create/open workspaces
  - create/select projects
  - create/search/update/delete tasks
  - render task hierarchy rows
  - manage team members
  - manage labels
  - manage milestones
- Expanded the frontend API layer and shared TypeScript contracts to match the Rust command surface.

## Important Constraints

- The Sprint 2 UI is intentionally a delivery console, not the final UX.
- `TaskTreeNode` remains a flat hierarchy row contract with `depth` and `path`.
- Label and milestone lists are currently workspace-wide and can be filtered client-side by project.
- `TaskUpdateRequest.project_id` is required and must match the existing task's project.

## Validation

Confirmed during Sprint 2:

- `cargo check --manifest-path src-tauri/Cargo.toml` using an isolated `CARGO_TARGET_DIR`
- `cargo test --manifest-path src-tauri/Cargo.toml` using an isolated `CARGO_TARGET_DIR`

Sprint note:

- Node-based frontend validation commands intermittently hung in the Codex desktop execution environment during this sprint, even after fixing a concrete Svelte syntax defect. The validation contract remains in place, but contributors should rerun frontend checks in a normal terminal if the embedded execution environment keeps the process open without diagnostics.

## Follow-On Work

Sprint 3 should build on this sprint by introducing the actual task list and Kanban surfaces rather than extending the temporary utility shell further.
