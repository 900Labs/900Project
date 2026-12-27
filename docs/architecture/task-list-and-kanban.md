# Task List and Kanban Architecture

## Purpose

Sprint 3 replaces the temporary task console with a shared workflow surface that lets contributors reason about one task model across two views:

- hierarchical list
- Kanban board

Both views are fed from the same persisted task dataset and the same filter state.

## Shared View Model

The v0.1.6 development build loads the following data.

- `listTasks(projectId)` for the canonical project task records
- `taskTree(projectId)` for ordered hierarchy rows with `depth` and `path`
- `searchTaskIds(projectId, query)` for every matching live task ID in the project. The ranked `searchTasks` command still returns at most 50 records.

The helper module in `src/lib/task-board.ts` derives the view state that both list and Kanban consume:

- shared search/status/assignee filters
- visible hierarchy rows
- board columns in the canonical status order
- persisted move plans for lane and status transitions
- pointer-drop plans that still compute from the full project task order

The four task views share one applied search, status and assignee. Text matches and the final intersection have separate counts. List labels extra ancestor rows and excludes them from both counts unless they qualify. Switching projects clears all filters. Reset also invalidates pending search responses. The roster’s **Unfinished tasks** shortcut opens List with only Done excluded.

## Persisted Ordering

Sprint 3 does not add a new reorder-specific backend command. Instead, it extends the existing `TaskUpdateRequest` contract so task moves can update:

- `status`
- `position`

The frontend computes a deterministic move plan, then replays that plan through `task_update`.

This keeps the IPC boundary stable while the product is still young, and it preserves `change_log` history for every ordering change. The tradeoff is that a single move can trigger multiple `task_update` calls when positions need to be reindexed.

## Kanban Rules

- The default status order is `backlog -> todo -> in_progress -> review -> done`.
- Moving left or right changes `status` and recalculates project ordering.
- Moving up or down reorders tasks within the current lane while preserving the relative order of other lanes.
- Board controls remain button-driven and keyboard reachable.
- Pointer drag/drop is now available from explicit card handles and still persists through the same `task_update` replay path.
- The pointer lifecycle is intentionally handle-scoped, touch-safe, and cancel-safe so interrupted gestures clear drag state instead of persisting partial moves.
- When search or board filters would hide project tasks, pointer drag is intentionally disabled so global persisted order is never recomputed from a partial visible subset.

## Hierarchy Rules

- The list view still depends on the flat `TaskTreeNode` shape from Sprint 2.
- Filters are applied to full task records.
- When a descendant matches a filter, ancestor rows remain visible to preserve context.
- Parent validation now rejects cross-project parent assignment and self-parenting.

## Current Limits

- There is no bulk reorder IPC endpoint yet, so complex moves replay multiple updates.
- The list view is not virtualized yet.
- Position ordering is project-scoped rather than parent-scoped, which is acceptable for the current slice but should be revisited before large-scale reordering and sync merge work.
