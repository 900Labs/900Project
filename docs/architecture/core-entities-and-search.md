# Core Entities and Search

This document describes the Sprint 2 domain slice that now exists in the codebase. It is intended to give incoming contributors a stable map of the current backend contracts before the richer list, Kanban, and Gantt views are layered on top.

## Scope Landed in Sprint 2

- Projects can be created, updated, archived, listed, and soft-deleted.
- Tasks can be created, updated, listed by project, soft-deleted, rendered as a hierarchy, and searched through FTS5.
- Team members, labels, and milestones now exist as first-class persisted entities.
- Sync-participating writes record deterministic `change_log` entries.
- The frontend speaks to the Rust backend through explicit Tauri commands instead of direct file or database access.

## Persisted Entities

The initial migration defines these relevant sync-participating tables:

- `projects`
- `tasks`
- `budget_categories`
- `budget_allocations`
- `team_members`
- `labels`
- `milestones`
- `task_dependencies`
- `time_entries`
- `task_labels`
- `change_log`

The migration also establishes local-only tables or local-only product state that intentionally stay outside export/import history:

- `project_templates`
- `recurring_task_rules`
- `app_settings`
- `timer_state`

## Current Command Surface

The current Tauri command families available to the frontend are:

- `workspace_status`
- `workspace_create`
- `workspace_open`
- `workspace_overview`
- `workspace_backup`
- `project_list`
- `project_create`
- `project_update`
- `project_archive`
- `project_delete`
- `project_dashboard`
- `report_project_snapshot`
- `project_budget_snapshot`
- `project_budget_category_create`
- `project_budget_category_delete`
- `project_budget_allocation_create`
- `project_budget_allocation_delete`
- `task_list`
- `task_tree`
- `task_search`
- `task_create`
- `task_update`
- `task_delete`
- `dependency_list`
- `dependency_create`
- `dependency_delete`
- `task_recurrence_list`
- `task_recurrence_create`
- `task_recurrence_delete`
- `team_member_list`
- `team_member_create`
- `team_member_delete`
- `label_list`
- `label_create`
- `label_delete`
- `milestone_list`
- `milestone_create`
- `milestone_delete`
- `template_list`
- `settings_list`
- `settings_upsert`
- `app_lock_status`
- `app_lock_configure`
- `app_lock_unlock`
- `app_lock_lock`
- `time_timer_state`
- `time_entry_list`
- `time_start`
- `time_pause`
- `time_resume`
- `time_stop`
- `export_project_pdf`
- `report_project_csv_export`
- `report_project_pdf_export`
- `export_project_bundle`
- `import_project_bundle`

These commands are registered in [`src-tauri/src/lib.rs`](/Users/samirusani/Desktop/Codex/900Labs/900Project/src-tauri/src/lib.rs) and implemented in [`src-tauri/src/commands.rs`](/Users/samirusani/Desktop/Codex/900Labs/900Project/src-tauri/src/commands.rs).

## Contract Notes

- `TaskUpdateRequest` includes `project_id` and the backend rejects cross-project updates for an existing task. This is a guardrail for future sync/import safety.
- `TaskTreeNode` is a flat row contract with `depth` and `path`, not a recursive nested tree payload. The UI is expected to render indentation from that flat result.
- Label and milestone list commands currently return workspace-wide data. Project scoping happens in the caller where needed.
- Task search uses FTS5 over title and description, backed by `tasks_fts` triggers in the main migration.
- Generated recurring tasks now carry `recurrence_rule_id` and `recurrence_key` columns. Those columns are part of the sync-participating task record so catch-up generation remains idempotent even after export/import.

## Integrity Invariants

- A task cannot be updated to point at itself, a task in another project, a deleted task, or any descendant that would create a parent-cycle.
- Live task dependencies are a project-local DAG. The backend rejects self-links, cross-project links, duplicate live links, and new dependency edges that would create a cycle.
- A task or project with the active local timer cannot be soft-deleted. The timer must be stopped or moved through the normal time-tracking workflow first so `timer_state` never points at a deleted task.
- Bundle import validates task parent graphs and dependency graphs before committing imported records. Imported data must satisfy the same graph invariants as direct command writes.

## Change Log Behavior

Current project, task, team member, label, and milestone mutations append to `change_log` with:

- entity type
- entity id
- operation
- field-change payload
- device id
- actor id
- timestamp
- version

This is still an early foundation rather than a final merge engine, but the contract is already important: new sync-participating mutations should keep the existing logging discipline instead of bypassing it.

## Frontend Shape

The current UI shell in [`src/App.svelte`](/Users/samirusani/Desktop/Codex/900Labs/900Project/src/App.svelte) is a foundation console, not the final product surface. It exists to exercise the domain contracts end to end and should be treated as temporary product scaffolding.

The current frontend responsibilities are:

- workspace create/open flows
- project creation and selection
- task creation, search, and hierarchy rendering
- supporting entity management for team members, labels, and milestones

Sprint 3 should replace this utility-style surface with the actual list and Kanban workflows while preserving the same backend contracts where possible.
