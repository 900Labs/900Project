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
- Translation coverage in this sprint focuses on:
  - shell copy
  - settings copy
  - task status labels
  - calendar event labels
  - template labels and descriptions
  - attachment workflow copy
- Locale-dependent labels are derived from stable IDs and enums rather than stored as translated database values.

## RTL Support

- Arabic enables `dir="rtl"` at the document and shell level.
- CSS now prefers logical properties such as `border-inline-end`, `padding-inline-end`, and `text-align: start/end` on the key shared surfaces.
- The shell grid mirrors sidebar placement for RTL instead of treating Arabic as LTR copy in a fixed layout.

## Template Expansion

- Seeded templates now include:
  - Blank
  - Software Sprint
  - NGO Program
  - Construction Delivery
  - Agriculture Program
  - Government Delivery
- Template localization is frontend-derived from stable template IDs so portable records stay locale-neutral.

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
- Blob garbage collection is now active in two places:
  - immediately after attachment deletion
  - on workspace create/open as a light consistency sweep
- Cleanup is hash-aware rather than row-aware:
  - a blob is removed only when no live attachment row still references its SHA-256
  - deduplicated blobs shared by multiple attachments survive until the final live reference is deleted
- Empty attachment-store prefix directories are pruned opportunistically after blob deletion.

## Known Gaps

- Attachment preview still delegates to the OS default application; there is no inline preview pane inside the shell yet.
- Some long-tail management copy still falls back to English and should keep moving into the shared catalog.
- Deeper in-app conflict resolution actions are still pending on top of the existing metadata-first merge model.
