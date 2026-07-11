# 900Project Architecture Overview

## Mission Fit

900Project is not a generic PM clone. It is a desktop-native, offline-first project management application designed for developing-economy operating conditions: intermittent electricity, constrained hardware, unreliable internet, and strong demand for locally owned data.

## System Shape

The application follows a three-layer desktop architecture:

1. **Svelte 5 frontend**
   - Kanban, list, Gantt, dashboard, settings, reporting, and template flows.
   - Local UI state and rendering.
2. **Tauri IPC boundary**
   - Explicit command surface between the frontend and Rust backend.
   - Event-driven cross-view synchronization where needed.
3. **Rust backend**
   - Workspace lifecycle, database services, migrations, command handlers, export/import, PDF generation, and security-sensitive operations.

## Data Foundations

- Data is persisted in SQLite.
- Large binary attachment content is stored in a workspace-local content-addressed blob store outside SQLite.
- Encryption at rest uses SQLCipher.
- Sync-participating mutations write to an append-only `change_log`.
- Transfer and merge behavior is built around replayable operations, not file-copy semantics.
- Some tables are deliberately local-only and must not leak into `.900proj` bundle sync semantics.
- Schema 6 makes recurring task rules sync-participating; app settings, templates, and timer state remain local-only.

## Non-Negotiable Product Constraints

- Core workflows must function offline.
- Data remains on the user's device.
- PDF export is part of the core product, not a stretch goal.
- Windows, Linux, and macOS are all supported.
- Performance and installer size targets are product requirements.
- Post-v1.1 scale claims should stay anchored in repo-owned fixture and report paths rather than ad hoc maintainer benchmarks.

## Key Build Risks to Retire Early

- Svelte DnD library choice under real PM-style card movement.
- Virtualization strategy for large task sets.
- Custom SVG Gantt rendering complexity and performance.
- Rust-based PDF generation quality and performance.
- Workspace encryption and migration ergonomics.

## Implementation Staging

- Sprint 0: repo bootstrap and architecture locks.
- Sprint 1: workspace/database/command foundation.
- Sprint 2: core entities, hierarchy, search, and supporting entity CRUD.
- Sprint 3: shared task list and Kanban workflow on top of the stable local-first core.
- Sprint 4: read-only Gantt rendering on the same task and milestone contracts.
- Sprint 5: time tracking, project templates, dashboard metrics, settings, and Rust-side PDF export.
- Sprint 6: workspace backup, `.900proj` bundle transfer, checksum validation, and conflict detection on top of the stable core.
- Sprint 7: MVP hardening, backend-enforced workspace locking, tighter shell permissions, initial i18n, and release workflow scaffolding.
- Sprint 8: interactive Gantt editing, dependency authoring, critical-path highlighting, and zoom-to-fit on top of the shared task model.
- Sprint 9: project budgets, donor allocations, and local recurring task generation layered on top of the stable core and existing bundle/change-log model.
- Sprint 10: project reporting, calendar views, offline CSV export, and WhatsApp-ready share text layered on top of the stable core.
- Sprint 11: content-addressed attachments, broader locale coverage, RTL shell direction, and additional sector templates layered on top of the stable core and bundle model.
- Sprint 12: native desktop file dialogs, localized transfer/export shell copy, preserved manual export-path overrides, and grouped import-conflict reporting layered on top of the existing bundle and attachment architecture.
- Sprint 13: backend-owned attachment open/reveal actions plus automatic orphaned-blob cleanup layered on top of the existing content-addressed attachment model.
- Sprint 14: CI trigger deduplication and workflow-hygiene updates so sprint work validates once on the PR to `main` and again after merge on `main`.
- Sprint 15: GitHub Actions runtime refresh so CI and release automation use current Node 24-based action releases instead of deprecated Node 20-era majors.
- Sprint 16: maintainer-side merge guarding so a private-repo workflow can still wait for green PR checks and the exact post-merge `main` run even when GitHub plan limits prevent branch-protection enforcement.
- Sprint 17: integrity and validation hardening for import graphs, attachment/task references, active-timer deletion, backup targets, and local verifier defaults.
- Sprint 18: in-app import conflict resolution actions that let a user retry the same bundle with explicit keep-local or use-incoming decisions, still applied transactionally.
- Sprint 19: backend-generated field-level conflict detail, localized side-by-side diff rendering, and local project/task focus actions layered on top of the existing in-app import resolution workflow.
- Sprint 20: frontend localization of backend-authored conflict field keys plus attachment-specific open/reveal actions layered on top of the existing import review drawer and backend-owned attachment commands.
- Sprint 21: deleted-task attachment reassignment controls plus backend attachment metadata updates layered on top of the existing content-addressed attachment model and conflict-review attachment flows.
- Sprint 22: explicit release-build variants for Linux, macOS, Windows online, and Windows offline installers, plus staged release manifests, optional signed updater artifacts, and draft-release publication plumbing.
- Sprint 23: bounded inline preview for local attachments plus reviewed incoming-side attachment preview/open/reveal flows tied to the current import-conflict bundle context.
- Sprint 24: signed-build updater client integration through Rust-owned status/check/install/restart commands, release-helper updater config gating, and disabled-state messaging for unsigned or offline variants.
- Sprint 25: optional macOS release signing and notarization plumbing, including Apple credential normalization and temporary App Store Connect API-key materialization inside the release helper.
- Sprint 26: release publish-asset verification that validates staged checksums, expected variants, release indexes, and updater manifests before draft-release upload.
- Sprint 27: side-by-side attachment conflict comparison that reuses the reviewed local and incoming preview commands, adds lightweight compare cues from conflict field diffs, and keeps the shell on the existing backend conflict payload.
- Sprint 28: attachment-only hybrid conflict resolution that lets import review keep one side's file bytes and the other side's attachment details while preserving the same reviewed conflict fingerprint contract.
- Sprint 29: attachment-aware grouped bulk resolution controls that can apply file-level hybrid choices only to eligible attachment conflicts inside a reason bucket without leaking invalid strategy values onto other entity types.
- Sprint 30: unresolved-first import review controls that hide already-selected conflicts and fully resolved reason groups while preserving the same explicit per-conflict resolution payload sent back to Rust.
- Sprint 31: reversible import-review selection controls that can clear one conflict, one reason group, or the whole current selection set without closing the review report or changing the backend merge contract.
- Sprint 32: selected-only import review controls that isolate the already-chosen conflict set so maintainers can audit the pending retry payload without creating backend review sessions or a second resolution shape.
- Sprint 33: import selection audit summary that adds stable strategy chips and per-conflict selected-action badges, still derived from the same explicit retry payload builder and selection map.
- Sprint 34: import review focus filters that let maintainers narrow the reviewed queue by entity type and attachment-specific capabilities, still derived entirely from the current conflict payload and local selection state.
- Sprint 35: import review handoff export that packages the explicit reviewed selections, stable strategy summary, and reviewed conflict fingerprint metadata into a maintainer-facing summary plus backend-written JSON artifact.
- Sprint 36: maintainer-verified notarized macOS release proof on top of the existing release verification and draft-publication workflow.
- Sprint 37: release rehearsal and recovery hardening that keeps staged artifact correction, updater publication, and draft-release recovery inside repo-owned scripts and docs.
- Sprint 38: deeper but still bounded attachment preview diagnostics for supported text-like formats and clearer unsupported-preview reasons.
- Sprint 39: keyboard-first import-review accessibility semantics, queue-status announcements, and deterministic focus fallback without adding backend review state.
- Sprint 40: a public transfer-fixture library with repo-owned generation and smoke entrypoints for import, attachment, and repair reproduction.
- Sprint 41: a release evidence ledger plus rollback drill that turn publish and recovery claims into repo-owned artifacts.
- Sprint 42: scale and performance gates with generated fixtures and a machine-readable report for large workspace, import-conflict, preview, and export paths.
- Sprint 43: an open-source maintainer handoff pack that routes fresh contributors to architecture, validation, release, rollback, and issue-triage entrypoints.
- Sprint 44: a backend-owned safe support-bundle export with deterministic summaries, repo-evidence pointers, and warning diagnostics that remain public-issue-safe by default.
- Sprint 45: a workspace-integrity audit plus explicit orphan-blob repair action that turn hidden corruption checks into a maintainer-facing health report without adding silent auto-heal behavior.
- Sprint 46: a repo-owned compatibility matrix that generates historical workspace and bundle fixtures, validates supported forward-load paths, and turns the unsupported schema-1 placeholder recurring-rule case into an explicit expected failure.
