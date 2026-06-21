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

## Known Gaps

- Attachment preview/open flows are still pending a deliberate capability decision.
- Some long-tail management copy still falls back to English and should keep moving into the shared catalog.
- Blob garbage collection after deletes is intentionally deferred; content-addressed deduplication matters more right now than aggressive cleanup.
