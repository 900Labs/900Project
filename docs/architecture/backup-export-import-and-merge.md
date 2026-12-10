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
- The sibling attachment directory is copied separately and currently contains plaintext files, including for SQLCipher-encrypted workspaces. A backup therefore contains plaintext attachments even when its database is encrypted.
- The backup destination must be different from the open workspace path. The backend rejects exact matches and same-file aliases so a backup cannot overwrite the database it is currently reading.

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
- The ZIP is not encrypted: payload and attachment entries are readable independently of the source workspace's encryption mode.

## Planned encrypted attachment storage

Encrypted attachment storage is planned for SQLCipher workspaces and their backups. Today, the sidecar, its backup copies and portable project exports contain plaintext. External applications can also retain copies of opened files.

### Storage and keys

- Generate a random attachment key for each encrypted workspace and store it inside its SQLCipher database. The workspace passphrase protects that database. Keep the key out of portable exports, app settings exposed to the UI, logs and support bundles.
- Use an established authenticated-encryption library with a versioned file format, a unique nonce for each write, and the expected content identity as authenticated data. Keep the existing plaintext SHA-256 as the logical identity for import compatibility and deduplication. Filenames and file sizes can still reveal information.
- Route attachment reads and writes through the same backend storage interface. Verify a blob before returning its contents. A workspace backup must include the encrypted database and matching encrypted sidecar. Portable project exports continue to use their existing plaintext format.
- For external viewing, create a private temporary copy only on request and clean it up when the session ends. Account for interrupted sessions and files retained by another application.

### Restartable migration

1. Inventory the referenced legacy blobs through the confined storage interface and verify their hashes. Stop on missing, corrupt or unsafe entries and preserve the original data.
2. Persist the key and migration journal in the encrypted database before converting any blob. Serialize attachment writes and backups with migration.
3. Encrypt each blob into a separate staging store, flush it, verify that it decrypts to the expected hash, and atomically publish it. Record progress durably. On restart, reuse the saved key and reconcile each file with the journal before continuing.
4. Switch the database to the new format only after every referenced blob verifies. Remove legacy plaintext copies after that switch is durable. Cleanup must be safe to repeat. Earlier backups and filesystem snapshots may retain plaintext.

### Acceptance criteria

- Upgrade and reopen an encrypted workspace containing duplicate, empty and large attachments. Check its original passphrase, metadata, deduplication identities, imports and exports. Plain workspaces must retain their current behavior.
- Interrupt migration at staging, publication, database switch and cleanup. After each restart, verify that at least one valid copy of every blob survives. Damaged files and wrong keys must return a clear error without revealing unauthenticated content.
- Restore an encrypted backup using the original passphrase. Check the restored contents, verify the on-disk files use the authenticated format, and exercise preview and external-file cleanup on each desktop platform.

## Exported Data Boundaries

- Sync-participating records are included:
  - project
  - tasks
  - budget categories
  - budget allocations
  - budget expense entries
  - task dependencies
  - project work calendars and capacity profiles
  - milestones
  - labels
  - task labels
  - referenced team members
  - recurring task rules
  - time entries
  - attachments
  - relevant `change_log`
- Local-only records are excluded:
  - `project_templates`
  - `app_settings`
  - `timer_state`
- Generated recurring tasks and their rule definitions are portable in schema 6. Existing generated tasks retain recurrence provenance, and future materialization continues after transfer.

## Bundle Resource Limits

- physical ZIP size: 528 MiB
- central directory: 8 MiB
- `manifest.json`: 1 MiB
- manifest entries: 4,096
- expanded bytes per entry: 64 MiB
- cumulative expanded bytes: 512 MiB

The archive entry set must exactly match the manifest. Only `payload.json` and canonical `attachments/<lowercase-sha256>` paths are accepted; duplicates, traversal, undeclared files, size drift, and checksum drift fail before merge writes.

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

- Manifest, checksum, semantic, history, domain, and target-collision validation happen before import writes and inside the merge transaction where target ownership can change concurrently.
- Manifest validation includes the bundle format version and schema version. Newer schema bundles are rejected instead of being partially interpreted by an older app build.
- Imported budget expense entries are normalized and validated before write using the same rules as local expense creation, so malformed dates, negative amounts, or cross-project category references are rejected at import time.
- Portable budget expense history includes deleted tombstones as well as live rows, so deleting an expense on one workspace remains replayable on another workspace that already imported the earlier live record.
- If any conflicts are detected, the current import returns a conflict report and does not commit partial writes.
- If no conflicts are detected, import upserts the bundle records and inserts any missing `change_log` entries.
- Before commit, import validates that the resulting task parent graph is acyclic and that the resulting task dependency graph is a project-local DAG.
- When live attachments are present, import stages their deduplicated content-addressed blobs and coordinates publication/rollback with the database commit.
- This gives Sprint 6 a safe transfer path and a reviewable merge report without pretending manual resolution is finished.

## Command Surface Added In Sprint 6

- `workspace_backup`
- `export_project_bundle`
- `import_project_bundle`

## Sprint 11 Extension: Attachments

- Attachment metadata now participates in bundle export/import as ordinary sync-participating records.
- Binary content is stored outside SQLite in a workspace-local content-addressed blob store and included in bundles only once per unique SHA-256 hash.
- Deleted attachment rows still preserve history through `change_log`, but only live attachment blobs are packed into the archive.

On Windows, keep active workspaces and workspace backup destinations on a local drive. Attachment writes and directory scans reject network-share paths. To archive a backup on a share, create it locally and transfer the database and its sibling attachment folder together.

Opening a stored attachment gives the external application a private temporary copy. **Show in folder** selects the managed file in the system file manager. 900Project checks the path before the handoff, and the file manager resolves it again.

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

## Sprint 18 Extension: In-App Conflict Resolution

- Bundle import still starts as a no-partial-write analysis pass.
- When conflicts are returned, the shell now lets the user choose one action per conflicted record:
  - keep local
  - use incoming
- Conflict reports include each side's latest operation, version, and change-log ID so delete-vs-edit choices can show which side deleted and which side edited.
- A second import request resubmits the same bundle path plus explicit per-record resolutions.
- Each submitted resolution echoes the reviewed conflict fingerprint: entity, reason, local version, incoming version, local change-log ID, and incoming change-log ID.
- The backend validates that the submitted resolutions still match the current conflict set before any write is committed. If the bundle path now points at different incoming history, or the local record changed after review, the retry is rejected.
- Resolution application remains transactional:
  - if any unresolved conflicts remain, the import still returns a report and commits nothing
  - if every conflict has a valid action, the backend applies all chosen outcomes in one transaction
- Resolved records do not replay the conflicting foreign branch verbatim into local history. Instead, the backend:
  - applies the chosen record state locally
  - writes a local `change_log` entry whose `field_changes` capture the resolved incoming change ID and chosen strategy
  - marks the entry as `delete` when the selected record is deleted and as `update` when it is live
- Workspace opening and bundle import repair older terminal resolution entries when the deleted record and recorded conflict history identify the incorrect operation. A repair preserves the deletion timestamp and change ID.
- Reimporting the exact same conflicting bundle after resolution will now skip those already-resolved records instead of surfacing the same conflict again.
- Attachment blob restoration now targets the final live attachment rows after merge decisions and resolutions, rather than blindly writing every incoming attachment payload. That avoids creating new orphan blobs for skipped records.

## Sprint 19 Extension: Conflict Detail UX

- Conflict summaries are now backend-authored review payloads instead of frontend-inferred placeholders.
- Each returned conflict can now include:
  - `display_name`
  - `project_id`
  - `related_task_id`
  - `field_diffs[]` with a stable field key, a first-pass display label, and local/incoming values
- The shell renders those diffs side by side and can jump back into the local project or task context when the referenced record still exists locally.
- Deleted-side values stay `null` in the backend payload. The shell derives the locale-specific deleted-state label from the conflict operation metadata instead of pretending a deleted row still has field content.

## Sprint 20 Extension: Conflict Review Actions

- The shell now localizes known `field_diffs[].field` keys through its own locale catalog and falls back to the backend-supplied display label only for unknown future keys.
- Live local attachment conflicts can now launch the stored blob or reveal it in the containing folder directly from the conflict details drawer, without widening the existing backend capability boundary.

## Sprint 21 Extension: Attachment Repair After Local Deletes

- Attachment rows that still point at a deleted local task now stay visibly distinguishable in the shell instead of being rendered as ordinary project-level attachments.
- The same attachment record can now be repaired in place by clearing its `task_id` or pointing it at another live task in the same project.
- The repair path is a normal attachment metadata update, so it keeps bundle portability and merge history aligned with the existing `attachments` change-log model.

## Sprint 23 Extension: Incoming Attachment Preview Boundary

- Attachment conflict summaries now carry reviewed incoming attachment metadata alongside the existing field-level conflict details.
- The shell does not read incoming bundle attachment files directly. Instead, Rust now owns three reviewed conflict-inspection commands:
  - preview incoming attachment bytes inline
  - open the incoming attachment in the platform default application
  - reveal the incoming attachment in the platform file manager
- Incoming open and reveal actions first extract the attachment to a deterministic temp preview directory after re-reading the archived bytes and re-checking the stored SHA-256. This keeps the inspection path consistent with the bundle-integrity contract instead of creating a generic bundle file API.
- Successful imports or workspace switches clear the cached incoming attachment preview context so a later retry cannot accidentally inspect stale bundle state.

## Sprint 27 Extension: Side-by-Side Attachment Compare

- The import conflict drawer can now expand both the local and incoming attachment preview for the same conflicted attachment in one compare action.
- The compare path reuses the same reviewed preview commands already in place for:
  - live local attachment preview
  - incoming bundle attachment preview
- The shell derives lightweight review cues from the backend-authored `field_diffs` payload instead of introducing a second backend summary contract:
  - same content
  - rename only
  - task placement only
  - metadata changed
  - content changed
- Changed fields are shown as chips alongside the dual preview so the reviewer can correlate the visual compare with the exact portable metadata that changed.
- This is still a review-only UX improvement. The merge model and resolution contract remain the same keep-local or use-incoming retry flow introduced in Sprint 18.

## Sprint 38 Extension: Reviewed Preview Diagnostics

- Local and incoming attachment preview still share the same reviewed Rust preview boundary, so diagnostics stay consistent between workspace blobs and `.900proj` bundle inspection.
- Preview failure is now more specific for common non-inline cases such as office documents, archive files, and audio or video files.
- Text-like preview coverage is broader, but it is still bounded to safe inline text rendering. This sprint does not introduce generic file reads, binary diffing, or any new merge behavior.

## Sprint 40 Extension: Public Transfer Fixture Library

- The repo now treats import/export reproducibility as a maintained artifact, not just a test side effect.
- Sprint 40's fixture library is generated on demand into `artifacts/transfer-fixtures/` through a Rust-owned entrypoint, not through private archives or ad hoc copied workspaces.
- The first public fixture catalog intentionally covers three maintainer workflows:
  - clean round-trip bundle import
  - reviewed attachment conflict reproduction with local and incoming preview
  - stale attachment repair after a deleted task
- Workspace fixtures stay self-contained as a database file plus its sibling `.attachments` directory. Fixture docs and smoke checks both treat that pair as the portability boundary.
- The smoke path reuses the existing backend import, preview, and attachment-update logic. Sprint 40 does not add any new product runtime commands or widen the existing attachment/file-system capability surface just to make fixtures easier to build.

## Sprint 44 Extension: Support Bundle Is Not a Transfer Artifact

- The transfer panel now also exposes support-bundle export because maintainers often need a public-safe diagnostic artifact next to backup and `.900proj` actions.
- Unlike workspace backups or `.900proj` bundles, a support bundle is not importable and does not attempt to preserve project state.
- The support bundle only carries:
  - redacted app/workspace summaries
  - whitelisted settings
  - repo-evidence pointers for release, fixture, and performance artifacts
  - warning diagnostics when those repo-owned artifacts are missing or unparseable
- It deliberately excludes workspace rows, attachment blobs, and live project content so issue reports can stay public-release-safe by default.

## Sprint 46 Extension: Compatibility Matrix and Version Policy

- The repo now treats workspace and bundle compatibility as an explicit maintainer contract instead of an implied side effect of migrations and import code.
- A repo-owned compatibility matrix command generates ignored artifacts under `artifacts/compatibility-matrix/` and writes one `report.json` covering:
  - supported workspace schema upgrades from every maintained `PRAGMA user_version` 1 through current schema 6
  - supported `.900proj` imports for manifest `format_version` 1 and bundle `schema_version` 1 through 6
  - one explicit expected-failure case for schema-1 placeholder `recurring_task_rules` rows
- The supported contract is forward-load only:
  - current builds may open older supported workspaces and import older supported bundles
  - current builds do not promise downgrade export for older app releases
- The unsupported schema-1 recurring-rule case is now explicit. If a legacy workspace still contains rows in the old placeholder `recurring_task_rules` table, migration stops with a clear error instead of silently dropping those local-only rows during the Sprint 9 table replacement.
- Bundle compatibility remains bounded by `manifest.json`:
  - newer bundle schema versions are rejected before any write
  - older supported bundle schemas are accepted through serde-defaulted payload fields instead of a second import payload contract

## Sprint 51 Extension: Recovery And Durability Drill

- The repo now treats recovery composition as a maintained artifact instead of a maintainer thought exercise.
- One repo-owned drill reruns compatibility validation and then materializes four recovery-state scenarios under `artifacts/recovery-drill/`:
  - recoverable round-trip
  - recoverable orphan-blob repair
  - blocked newer-bundle import
  - manual-intervention checksum mismatch
- The primary report is `artifacts/recovery-drill/report.json`, and it points back to the scenario-local integrity artifacts plus the nested compatibility report.
- Sprint 51 makes one durability boundary explicit:
  - SQLite workspace backup validates the database file path only
  - attachment durability is still proven through `.900proj` bundle export/import plus integrity-audit evidence
- The repair boundary remains intentionally narrow:
  - `prune_orphan_attachment_blobs` is still the only explicit repair action
  - blocked or manual-intervention cases are recorded, not silently rewritten

## Sprint 28 Extension: Attachment Hybrid Resolutions

- Attachment conflicts can now use two attachment-only hybrid strategies in addition to the existing keep-local and use-incoming paths:
  - keep the local file bytes while applying the incoming attachment details
  - use the incoming file bytes while preserving the local attachment details
- The backend still validates the same reviewed conflict fingerprint before any write is committed:
  - entity
  - reason
  - local and incoming versions
  - local and incoming change-log IDs
- Hybrid attachment strategies are intentionally narrow:
  - only live attachment `edit_vs_edit` conflicts are eligible
  - the conflict must contain both file-content divergence and attachment-detail divergence
  - non-attachment entities still reject the hybrid strategy values outright
- For these strategies, "file" means the content-coupled fields:
  - `sha256`
  - `byte_size`
  - `media_type`
- "Attachment details" currently means:
  - `file_name`
  - `task_id`
- A hybrid attachment resolution applies the live record and writes one local merge-resolution `update` entry in the same transaction.

## Sprint 29 Extension: Attachment-Aware Bulk Resolution Groups

- Grouped import-review toolbars can still apply keep-local or use-incoming to every conflict in the selected reason bucket.
- For reason groups that include eligible attachment edit conflicts, the same toolbar can now also apply:
  - keep local file
  - use incoming file
- These grouped hybrid actions do not widen the backend merge contract. Instead, the frontend now skips conflicts that cannot legally accept the chosen strategy:
  - task, project, label, milestone, and dependency conflicts are ignored for attachment-only hybrid strategies
  - attachment conflicts that are delete-vs-edit or metadata-only are also ignored
- The final payload sent back to Rust still contains only explicit per-conflict decisions, and the backend still re-validates each selected strategy against the reviewed conflict fingerprint before committing anything.

## Sprint 30 Extension: Unresolved-First Review Queue

- Import review can now switch between:
  - all conflicts
  - unresolved conflicts only
- This visibility mode is frontend-derived from the existing `importResolutionSelections` state. It does not create a second backend review cursor or any new persisted merge state.
- Reason groups now carry enough derived metadata for the shell to show review progress without changing the backend conflict payload:
  - total conflicts in the group
  - already selected conflicts
  - unresolved conflicts still visible in the queue
- In unresolved-only mode, fully selected groups disappear from the queue immediately, but the underlying selected resolutions remain part of the final retry payload until the user clears the report or changes a decision.

## Sprint 31 Extension: Reversible Review Selections

- Import review can now remove reviewed decisions without discarding the entire conflict report:
  - one conflicted record at a time
  - every selected record inside one reason group
  - the entire current reviewed selection set
- These clear and reset actions stay frontend-derived from `importResolutionSelections`. They do not introduce backend session state, partial write behavior, or a second resolution payload shape.
- The shell no longer forces a full report reset just to make a conflict unresolved again. Selected records remain reviewable through `All conflicts`, and Sprint 32 adds a dedicated `Selected only` queue for auditing that subset directly.

## Sprint 32 Extension: Selected-Only Review Queue

- Import review can now switch between:
  - all conflicts
  - unresolved conflicts only
  - selected conflicts only
- The selected-only queue is still derived entirely from the existing `importResolutionSelections` map and grouped conflict metadata. It does not create a backend review cursor, a second resolution payload, or any persisted temporary merge state.
- In selected-only mode, each reason group shows only the conflicts that currently contribute to the pending retry payload, while still surfacing the group's total conflict count for context.
- Selected-only group toolbars keep clear/reset affordances available, but reason-level bulk apply controls stay out of that audit mode because they operate on the full reason bucket.

## Sprint 33 Extension: Import Selection Audit Summary

- Import review now derives a stable strategy summary from the same explicit per-conflict selections that build the backend retry payload.
- The audit summary keeps one fixed strategy order:
  - keep local
  - keep local file
  - use incoming file
  - use incoming
- Selected conflicts also show their chosen action inline, which makes the selected-only queue easier to scan without introducing any backend review session state or a second temporary selection model.

## Sprint 34 Extension: Import Review Focus Filters

- Import review can now narrow the visible queue on two frontend-derived axes in addition to the existing visibility modes:
  - entity type
  - attachment-specific review capabilities
- These filters stay shell-local and are computed entirely from the reviewed conflict payload plus the current `importResolutionSelections` map.
- The filter layer does not add:
  - backend review cursors
  - persisted temporary review state
  - a second retry payload shape
- Attachment capability filters are intentionally bounded to capabilities the shell already exposes from the current payload, such as:
  - attachment-conflict-only review
  - local attachment actions
  - incoming attachment actions
  - compare-ready attachment conflicts
  - hybrid-file-resolution-eligible attachment conflicts
- Group counts and selected-resolution audit behavior still derive from the same underlying conflict list.
- Reason-level apply and clear actions now operate on the current focus-filtered slice of that reason bucket. In `unresolved` mode that still lets a maintainer clear or replace hidden selected records inside the same focus slice, but it no longer mutates records outside the active entity/capability filters.

## Sprint 35 Extension: Import Review Handoff Export

- Import review can now produce two maintainer-facing handoff outputs from the same reviewed state that drives retry:
  - a human-readable summary suitable for copy/paste handoff
  - a backend-written JSON artifact suitable for audit trails or support/debugging
- Both outputs stay derived from the existing shell state:
  - the current reviewed conflict payload
  - the explicit `importResolutionSelections` map
  - the exact retry payload built from those selections
- The JSON handoff artifact is intentionally narrow. It captures:
  - project identity
  - total, selected, and unresolved conflict counts
  - the stable strategy summary
  - the exact per-conflict retry resolutions, including local and incoming version plus change-log IDs
  - lightweight human-readable identifiers such as `display_name`
- The artifact intentionally does not capture:
  - full field-diff payloads
  - attachment preview bytes
  - generic bundle contents
  - hidden backend review-session state
- Focus filters and queue mode are maintainability aids, not a second source of truth. The exported handoff data is derived from the full reviewed conflict set and the explicit selected resolutions, not from whichever subset is currently visible in the queue.
- Filesystem ownership stays backend-side. The shell still chooses the destination path through the existing desktop dialog layer, but Rust owns the final JSON write and returns the standard `ExportArtifact` response.

## Sprint 39 Extension: Import Review Accessibility and Keyboard Flow

- Import review accessibility stays shell-local and derived from the existing conflict payload plus `importResolutionSelections`. Sprint 39 does not add:
  - backend review sessions
  - alternate retry payloads
  - persisted temporary accessibility state
- Queue modes now expose explicit selection state through one review-mode control group. Reason groups, per-conflict action clusters, and detail actions all carry accessible names derived from the same human-facing conflict labels already shown in the shell.
- Focus retention is deterministic and local:
  - if a conflict row stays visible after a selection change, focus returns to the relevant row action
  - if a row disappears in `unresolved` or `selected` review, focus falls forward through the current visible queue and then back to stable mode or reset controls
  - no hidden cursor or backend-owned review position is introduced
- Preview and compare controls now expose their expanded state and controlled regions explicitly, so local-preview, incoming-preview, and side-by-side compare surfaces remain understandable to assistive technology without changing the preview contract itself.
- Live status announcements are derived from the same existing review state:
  - total versus selected conflict count
  - current review mode
  - whether focus filters are active
  - current empty-state message when the visible queue is exhausted
- The accessibility layer is intentionally scoped to the import-review surface. Global hotkeys, broader shell focus jumps, or new navigation models remain deferred until a later sprint proves they are necessary.

## Follow-on Work

- Future sync and bundle work should keep the same local-only table boundary and avoid collapsing temporary local state into portable history.
- Sprint 18 intentionally resolves the current bundle against the local workspace. It does not yet create a full cross-device merge lineage that would automatically propagate the same decision into future divergent bundles from another device.
- Attachment-aware merge decisions remain intentionally bounded. Sprint 30 through Sprint 32 improve the review queue around the existing strategies; they do not open arbitrary per-field mixing across entities.
