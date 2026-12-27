# Attachments and Globalization Architecture

## Scope

Sprint 11 extends the stable offline-first core in four directions:

1. Local content-addressed attachments.
2. Portable attachment export/import inside `.900proj` bundles.
3. Broader locale coverage across key workflow surfaces.
4. RTL shell direction for Arabic plus additional sector templates.

## Attachment Model

- Attachments are first-class project records in SQLite through the `attachments` table.
- Each row stores:
  - `project_id`
  - optional `task_id`
  - `file_name`
  - optional `media_type`
  - `byte_size`
  - `sha256`
  - sync-participating metadata (`device_id`, `version`, `deleted_at`, timestamps)
- Attachment creates and deletes append deterministic `change_log` entries under the `attachments` entity type.
- Attachment creates validate the target project and optional task before writing blob bytes. A task-linked attachment must reference a live task in the same project.

## Content-Addressed Storage

- Binary attachment content is not stored inside SQLite.
- The workspace owns a sibling content store at:
  - `<workspace-path>.attachments/`
- Blob paths are derived from SHA-256:
  - `blobs/<first-two-hex>/<full-sha256>`
- The backend verifies blob bytes against the stored SHA-256 during both export and import.
- Reused files are deduplicated automatically because multiple attachment rows can point at the same blob hash.

## Bundle Portability

- `.900proj` now contains:
  - `manifest.json`
  - `payload.json`
  - `attachments/<sha256>` for each unique live attachment blob referenced by the payload
- The payload carries attachment metadata as portable records.
- The archive carries each unique live blob only once, even when several attachment rows reuse it.
- Deleted attachment rows keep their history through `change_log`, but their blob bytes are not packed into the bundle.

## Merge Behavior

- Attachment metadata uses the same change-log ancestry merge model as projects, tasks, labels, milestones, budgets, and time entries.
- Import restores live attachment blobs into the local workspace content store before the transaction commits.
- Conflict detection remains metadata-first:
  - `edit_vs_edit`
  - `delete_vs_edit`
  - `no_common_ancestor`

## Localization Model

- Supported locales are now:
  - English
  - French
  - Spanish
  - Arabic
  - Swahili
  - Hindi
- The locale setting remains local-only in `app_settings`.
- Before opening or unlocking a workspace, the sidebar language selector
  controls the current session, including recovery. Opening an unlocked
  workspace loads its saved language when present.
- In an open workspace, Settings previews changes immediately. Save records
  the preference for that workspace. Refreshing other data preserves a pending
  language choice. The native share preview accepts an optional
  `previewLocale` and does not save it.
- The shell binds translations and regional formatters to the selected
  language. This keeps mounted controls, live announcements and the import
  handoff summary in sync while preserving edits and focus.
- Calendar dates use Gregorian day values without a time-zone shift. Clock
  timestamps use local time in the shell. Weekday identifiers still start at
  Monday. Arabic uses Arabic-Indic digits and Hindi uses Indian grouping.
  [Budget entry](recurrence-and-budgets.md#amounts-in-the-interface) has its own precision rules.
- The interface covers projects, tasks, dependencies, planning, budgets, team
  management, reporting controls, settings, recovery, transfers and maintenance.
  The application supplies localized native picker titles and filter names.
  The operating system controls the picker buttons and other system text.

The Create form offers encryption for a new workspace. The Open form asks
whether the selected workspace is already encrypted. For older encrypted
workspaces, the warning identifies which copy is upgraded in place and
which files to keep together. When a workspace cannot be read, the recovery
message directs the user to verify a backup and restore it to a new file.
See [guided recovery](backup-export-import-and-merge.md#guided-recovery)
and the [six-language checks](../process/local-validation.md#six-language-regression-checks).

### Display messages and validation

- Domain catalogs under `src/lib/i18n/` group complete messages in the order
  English, French, Spanish, Arabic, Swahili and Hindi. Bind the catalog to the
  active locale in a reactive statement. Replace named placeholders once so
  values containing braces or dollar signs stay intact.
- Use localized labels for known status, role, frequency and dependency codes.
  Counts use regional digits and plural rules. Board actions describe the
  destination status, including in the accessible name.
- Validation alerts retain the information needed to render them again when
  the language changes. The native command error envelope keeps its `message`
  field and carries a stable code. Map new cases in `src-tauri/src/error.rs`
  and `src/lib/i18n/native-errors.ts`. Unknown failures get safe localized
  guidance. Backup verification and restore retain dedicated recovery codes.
- Import comparisons localize known field names and values at display time.
  Fields labeled in milliseconds or minor units retain their original
  unit and integer precision. IDs, file hashes, original text and resolution
  payloads remain unchanged. Integrity review presents translated explanations
  and separates technical diagnostics from the guidance.
- Picker examples are localized. Suggested project filenames retain Unicode
  letters and combining marks, with stable extensions and export suffixes.
  The app preserves author-supplied update notes and existing project text.
- The WhatsApp preview follows the current selection. Save the language
  preference to apply it to [both PDF modes](print-ready-pdf-layouts.md#report-language)
  and the human-readable summary in the CSV. Structured fields retain
  their original formats.
- The Rust report templates in `src-tauri/src/db/report_text.rs` and
  `src-tauri/src/pdf.rs` share labels and regional formats through
  `src-tauri/src/report_format.rs`. Keep the same six-language order as the
  interface and use named placeholders for values that change position.

## RTL Support

- Arabic enables `dir="rtl"` at the document and shell level.
- CSS now prefers logical properties such as `border-inline-end`, `padding-inline-end`, and `text-align: start/end` on the key shared surfaces.
- Grid auto-placement starts at the right edge in Arabic. The desktop sidebar
  and workspace share a first row. Narrow windows stack the panels.
- File paths and the Gantt time axis run left to right. User text uses automatic
  direction or bidirectional isolation where it appears beside other labels.

## Template Expansion

- Seeded templates now include:
  - Blank
  - Software Sprint
  - NGO Program
  - Construction Delivery
  - Agriculture Program
  - Government Delivery
- The shell derives template labels and descriptions from stable IDs.
- The `project_create` command accepts an optional `previewLocale`. New
  template tasks, labels and milestones use this active language or the saved
  workspace language when omitted. Creation leaves the preference unchanged.
- Starter text becomes editable project data. Changing the language leaves
  existing records alone. Bundles preserve this text and the domain codes.
- The default work-week name follows the interface until edited. Saved custom
  calendar names and unsaved edits, including an empty field, are preserved.

## Sprint 12 Extension: Native Dialogs and Shell Coverage

- The frontend now uses Tauri's dialog plugin for:
  - workspace create/open file selection
  - attachment source picking
  - backup destination selection
  - PDF and CSV export destination selection
  - `.900proj` import/export path selection
- Manual path entry remains supported. The dialog flow is a shell-level UX improvement, not a backend requirement.
- Suggested export paths now preserve manual user overrides instead of being recomputed over the top of custom selections every time the project view refreshes.
- Locale coverage now includes the transfer/export shell surfaces that were still hard-coded in English during Sprint 11:
  - dialog titles
  - export and backup field labels
  - import report labels
  - grouped conflict guidance

## Sprint 13 Extension: Attachment Open Flows and Blob Cleanup

- Attachment actions now stay backend-owned instead of exposing a generic shell plugin or arbitrary file-open path API to the frontend.
- The shell can now:
  - open an attachment blob in the system default application
  - reveal the attachment blob in the platform file manager
- Both actions resolve an attachment ID to the managed content-addressed blob path first, then launch the platform command from Rust:
  - macOS: `open` / `open -R`
  - Windows: `explorer`
  - Linux: `xdg-open`
- In the v0.1.6 development build, opening a workspace preserves unlinked files for recovery.
- Confirmed project, task and attachment deletions only consider files associated with the deleted records. A shared file survives until the final live reference is deleted.
- To remove unrelated unlinked files, run the integrity audit and explicitly confirm cleanup. Keep a verified backup before removing files.
- Empty attachment-store prefix directories are pruned opportunistically after blob deletion.

## Sprint 17 Extension: Integrity Guards

- Attachment blob writes now happen inside the create flow only after project/task validation and before the metadata transaction commits.
- If attachment creation fails because the task is deleted or belongs to another project, the backend returns an error without leaving a new orphaned blob in the content store.
- Attachment listing does not surface stale task titles for deleted tasks, which keeps broken task links detectable in the shell without inventing a second attachment state.

## Sprint 18 Extension: Conflict Resolution Import Path

- Bundle import no longer restores attachment blobs from the raw incoming attachment list alone.
- After merge decisions and conflict resolutions are applied, the backend restores blob content only for the final live attachment rows that remain in the transaction.
- This keeps keep-local attachment resolutions from creating fresh orphan blobs for skipped incoming files.

## Sprint 19 Extension: Conflict Detail Localization

- The locale catalog now covers the conflict-detail shell controls introduced on top of the import workflow:
  - view details
  - local value
  - incoming value
  - deleted-state rendering
  - focus-record actions
- Generic field-level diff rendering now also applies to attachment conflicts because the backend emits attachment display names and field diffs through the shared `ConflictSummary` payload.

## Sprint 20 Extension: Attachment Conflict Review Actions

- The shell now localizes known conflict diff field labels from the backend `field` key instead of rendering the backend fallback label verbatim.
- Rust still sends a first-pass English fallback label in `field_diffs[].label` for forward compatibility, but the shipped shell now prefers its own locale catalog whenever the field key is known.
- Attachment conflicts with a live local row now expose `Open` and `Show in folder` actions directly from the conflict details drawer by reusing the backend-owned attachment commands added earlier.

## Sprint 21 Extension: Deleted-Task Attachment Reassignment

- Stale attachment rows linked to deleted tasks remain visible in the shell with a dedicated deleted-task label instead of being flattened into ordinary project-level attachments.
- The backend now supports attachment metadata updates that keep the attachment inside its original project while allowing the optional `task_id` to be cleared or reassigned to another live task in that same project.
- Attachment reassignment writes a normal `attachments` `update` entry into `change_log`, carrying the resolved `task_id` plus the existing file metadata needed for future merge review.
- The shell keeps per-attachment reassignment selections only for currently stale links and drops them automatically once the attachment is repaired or the live task list changes.

## Sprint 23 Extension: Inline Preview and Incoming-Side Inspection

- Local attachment preview is now a backend-owned attachment-ID command, not a generic frontend file-read path:
  - the Rust layer classifies previewable file types
  - images and PDFs return inline `data:` URLs
  - text-like files return bounded preview text
  - oversized or unsupported files return an explicit unsupported preview payload instead of a silent shell failure
- Inline preview now appears directly in the attachment panel for live local attachments.
- Bundle-import conflict review now keeps a reviewed incoming-attachment preview context in app state:
  - the context is keyed by the current bundle path plus per-conflict incoming attachment metadata
  - incoming preview reads attachment bytes back out of the `.900proj` archive only through Rust
  - incoming open and reveal actions materialize a temporary verified file only when the reviewer explicitly asks for it
- Conflict payloads for attachment records now include `incoming_attachment` metadata so the shell can inspect incoming files even when the local attachment row was deleted already.

## Sprint 27 Extension: Attachment Compare Ergonomics

- The conflict drawer can now open a single side-by-side compare view for attachment conflicts that still have both local and incoming metadata available.
- Local and incoming previews now share the same loader helpers as the standalone preview buttons, so compare mode does not widen the attachment capability surface or fork the preview logic.
- The shell derives localized compare guidance from stable conflict field keys and the existing attachment metadata:
  - same content
  - rename only
  - task placement only
  - metadata changed
  - content changed
- Compare mode also surfaces changed-field chips directly from `field_diffs[]`, keeping the backend as the source of truth for what changed while improving reviewer scan speed.

## Sprint 28 Extension: Hybrid Attachment Resolution

- Import review can now choose between four attachment outcomes for eligible live edit conflicts:
  - keep local
  - keep local file
  - use incoming file
  - use incoming
- The hybrid file choices intentionally split attachment fields into two buckets:
  - file-coupled fields: `sha256`, `byte_size`, `media_type`
  - attachment-detail fields: `file_name`, `task_id`
- The frontend only exposes the hybrid options when the backend conflict payload shows both:
  - a file-content difference
  - a detail difference
- The backend re-validates those hybrid constraints before applying the resolution, so the shell cannot force a hybrid strategy onto:
  - delete-vs-edit attachment conflicts
  - metadata-only attachment conflicts
  - non-attachment conflicts
- This keeps attachment hybrid resolution additive to the existing reviewed preview/open/reveal boundary instead of turning import review into arbitrary record patch editing.

## Sprint 29 Extension: Grouped Hybrid Attachment Actions

- Reason-group toolbars inside import review can now surface attachment-only bulk file actions when the current group contains eligible live attachment edit conflicts.
- Those grouped actions still map onto the same four reviewed attachment outcomes:
  - keep local
  - keep local file
  - use incoming file
  - use incoming
- The shell explicitly treats the file-level bulk actions as attachment-only. If the same reason group also contains task or project conflicts, those conflicts keep their existing selections and do not receive an invalid attachment-only strategy.
- This keeps the grouped review UX aligned with the backend-owned hybrid eligibility rules instead of letting convenience bulk actions create frontend-only state the backend must later reject.

## Sprint 30 Extension: Unresolved-First Attachment Review

- Import review can now hide already-selected conflicts from the current queue while keeping those selections intact for the final retry payload.
- Attachment conflict groups participate in the same unresolved-first queueing as every other entity type, but they preserve the extra attachment-only cues already in place:
  - hybrid-eligible group hints
  - side-by-side compare actions
  - inline local and incoming preview details
- This keeps large attachment-heavy conflict sets workable without broadening the attachment merge contract or inventing any attachment-only review state on the backend.

## Sprint 31 Extension: Reversible Attachment Review Selections

- The same import drawer can now clear:
  - one selected attachment conflict
  - every selected attachment conflict in the current reason group
  - the entire reviewed selection set
- These reset actions reuse the shared import-selection helpers, so attachment conflicts stay on the same explicit per-conflict resolution model as tasks, projects, and other records.

## Sprint 32 Extension: Selected-Only Attachment Review

- Attachment conflicts now participate in a selected-only import queue alongside tasks, projects, and other entities.
- This selected-only mode keeps the existing attachment-specific review cues in place:
  - hybrid-eligible group hints for the visible selected subset
  - shared compare and preview actions for the selected conflicts still under audit
  - the same explicit per-conflict payload that will be retried through Rust
- No attachment-specific backend state was added. The queue is still a frontend projection over reviewed conflict selections.

## Sprint 33 Extension: Attachment Resolution Audit Labels

- Attachment conflicts now echo their selected retry strategy directly inside the conflict row, so the selected-only queue no longer depends on highlighted action buttons alone during file-versus-details review.
- The shared payload summary also counts attachment-only file strategies alongside the generic keep-local and use-incoming paths, making hybrid attachment decisions visible at the same audit layer as every other entity type.

## Sprint 38 Extension: Preview Diagnostics and Text-Like Coverage

- Attachment preview stays intentionally backend-owned and bounded:
  - inline image and PDF preview still stops at the binary size cap
  - inline text preview still reads only the first 128 KB
  - unsupported formats still fall back to reviewed open and reveal actions
- The backend now recognizes a broader set of safe text-like formats for inline preview, including common config, data, markup, and source-file extensions or MIME types that still render safely inside a `<pre>` block.
- Unsupported preview now carries clearer maintainer-facing reasons for common non-inline cases:
  - office documents
  - archive files
  - audio or video files
- The shell maps those reasons to localized guidance without widening the attachment capability surface or introducing any new merge strategy.

## Known Gaps

- Attachment preview is intentionally bounded to images, PDFs, and text-like files. Other formats still fall back to explicit open and reveal actions.
- Attachment merge remains deliberately constrained. The shell now supports file-versus-details hybrid choices for live edit conflicts, grouped bulk application of those same choices, unresolved-first and selected-only review filtering, reversible selection resets, and reviewed compare surface, but it still does not expose arbitrary per-field patching or richer binary diffing.
