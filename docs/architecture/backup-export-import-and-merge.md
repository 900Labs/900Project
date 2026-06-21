# Backup, Export/Import, and Merge Architecture

## Scope

Sprint 6 adds the first portable project transfer path and the first merge-aware import path:

1. Workspace backup through SQLite's backup API.
2. `.900proj` project bundle export.
3. Bundle import with checksum validation.
4. Change-log-aware conflict detection for divergent histories.

This is the first concrete step from "sync-ready" architecture toward real multi-device portability.

## Backup Model

- Workspace backup is implemented inside the Rust backend, not by copying the SQLite file from the UI.
- The workspace runs in WAL mode, so a naive file copy of only the main database file is not a safe backup strategy.
- The current backup flow uses SQLite's online backup API and preserves the workspace's encryption mode.

## Bundle Format

- `.900proj` is a ZIP archive.
- The current archive contains:
  - `manifest.json`
  - `payload.json`
  - `attachments/<sha256>` entries for each unique live attachment blob referenced by the payload
- `manifest.json` stores:
  - bundle format version
  - schema version
  - project identity
  - export timestamp
  - file checksum metadata
- `payload.json` stores the exported project state for sync-participating records plus relevant `change_log` history.

## Exported Data Boundaries

- Sync-participating records are included:
  - project
  - tasks
  - budget categories
  - budget allocations
  - task dependencies
  - milestones
  - labels
  - task labels
  - referenced team members
  - time entries
  - attachments
  - relevant `change_log`
- Local-only records are excluded:
  - `project_templates`
  - `recurring_task_rules`
  - `app_settings`
  - `timer_state`
- Generated recurring tasks are still exported because they are ordinary `tasks` rows with recurrence provenance columns. The rule definitions themselves remain local-only.

## Merge Model

- Import uses change-log ancestry rather than version comparison alone.
- The current merge algorithm groups histories by `(entity_type, entity_id)` and looks for the last common change-log entry ID between local and incoming history.
- Outcomes:
  - no local history: apply incoming entity
  - common ancestor and only incoming advanced: apply incoming entity and replay missing history
  - common ancestor and only local advanced: keep local entity and skip import for that record
  - both advanced after the common ancestor: surface a conflict
- Conflict categories currently surfaced:
  - `edit_vs_edit`
  - `delete_vs_edit`
  - `no_common_ancestor`

## Import Semantics

- Manifest and checksum validation happen before import writes.
- If any conflicts are detected, the current import returns a conflict report and does not commit partial writes.
- If no conflicts are detected, import upserts the bundle records and inserts any missing `change_log` entries.
- When live attachments are present, import also restores their deduplicated content-addressed blobs into the local workspace attachment store before committing the transaction.
- This gives Sprint 6 a safe transfer path and a reviewable merge report without pretending manual resolution is finished.

## Command Surface Added In Sprint 6

- `workspace_backup`
- `export_project_bundle`
- `import_project_bundle`

## Sprint 11 Extension: Attachments

- Attachment metadata now participates in bundle export/import as ordinary sync-participating records.
- Binary content is stored outside SQLite in a workspace-local content-addressed blob store and included in bundles only once per unique SHA-256 hash.
- Deleted attachment rows still preserve history through `change_log`, but only live attachment blobs are packed into the archive.

## Sprint 12 Extension: Transfer UX

- Bundle, backup, PDF, and CSV flows now use native desktop open/save dialogs in the shell instead of requiring path-only entry.
- Import reporting is now grouped by conflict reason with localized labels and guidance:
  - concurrent edits
  - delete-vs-edit
  - no common ancestor
- The underlying merge contract is unchanged:
  - conflicts still block partial writes
  - successful imports still restore records, history, and referenced attachment blobs in one transaction
- This keeps Sprint 12 as a UX and operability layer on top of the existing merge model rather than a semantic rewrite of bundle import.

## Follow-on Work

- Manual conflict resolution is still review-only. The shell now explains grouped conflicts more clearly, but it still does not offer in-app "pick local/pick incoming" actions.
- Future sync and bundle work should keep the same local-only table boundary and avoid collapsing temporary local state into portable history.
