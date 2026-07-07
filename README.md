# 900Project

900Project is an offline-first desktop project management application for SMEs, NGOs, contractors, and public-sector teams in developing economies. It is being built with Tauri v2, Svelte 5, Rust, and SQLite/SQLCipher to deliver enterprise-grade PM workflows without servers, subscriptions, or persistent internet access.

## Product Direction

- Offline-first by default. Core workflows must work with no internet connection.
- Local-first data ownership. User data stays on-device and is exportable.
- Sync-ready architecture. Mutations are recorded in an append-only `change_log`.
- Resource-conscious desktop delivery. The target is low memory usage, fast startup, and modest installer sizes.
- Print-ready workflows. PDF export is a core requirement, implemented in Rust for cross-platform consistency.
- Cross-platform parity. Windows, Linux, and macOS are all supported, with platform-appropriate testing depth.

## Current Status

The repository has completed the ordered Sprint 36 through Sprint 59 post-v1.1 polish and continuation baseline, followed by the Sprint 60 through Sprint 67 post-polish additional-scope and closeout lane. Sprint 66 is complete as the final print-ready PDF-layout slice. Sprint 67 is complete as the final closeout-status and drift-guard slice. There is no active continuation slice. Remaining ordered continuation after Sprint 67: none. Sprint 72 is a standalone public-release foundation follow-on for licensing, governance, support, metadata, and release-workflow path hygiene. Sprint 73 polishes the release-facing app shell, Sprint 74 adds the first-public-`v0.1.0` release-candidate gate, and Sprint 75 fixes first-screen `v0.1.0` release identity consistency before tagging. The current product and maintainer surface includes the completed Sprint 36 through Sprint 66 product baseline plus the completed Sprint 67 closeout-status and drift-guard surface:

The ordered continuation lane remains closed after Sprint 67. Sprint 68 through Sprint 75 are standalone post-closeout maintainer and release-readiness follow-ons that tighten repo-owned hygiene, warning-free validation, duplicate-copy detection, public repository readiness, release UI polish, first-tag preflight proof, and first-screen release identity consistency without reopening product scope.

1. Workspace creation and opening with SQLite or SQLCipher-backed storage.
2. Device identity persistence and append-only `change_log` recording.
3. Project CRUD with archive and soft-delete behavior.
4. Hierarchical task CRUD with recursive tree loading and FTS-backed search.
5. Team member, label, and milestone management.
6. A shared task workspace with hierarchical list, Kanban, and interactive Gantt views using one project-local task model.
7. Project-scoped search, shared task filters, and persisted lane/order movement across workflow views.
8. Project templates with seeded starter tasks, milestones, and labels for Blank, Software Sprint, and NGO work.
9. Workspace-local app settings and a single-active-timer workflow that writes durable `time_entries`.
10. Project dashboards plus Rust-generated PDF export.
11. Workspace backup plus `.900proj` project bundle export/import with manifest and checksum validation.
12. Change-log-aware conflict detection that surfaces edit-vs-edit and delete-vs-edit import conflicts.
13. Backend-enforced workspace locking with a PIN-hash-backed local lock state.
14. Reduced desktop permissions and unused plugin removal in the default Tauri shell.
15. Expanded locale coverage for English, French, Spanish, Arabic, Swahili, and Hindi across key shell, template, task-status, and attachment surfaces.
16. CI concurrency control plus a manual cross-platform release build workflow.
17. Dependency authoring, critical-path highlighting, drag-to-move, drag-to-resize, and zoom-to-fit inside the shared project timeline.
18. Project budget planning with category budgets, donor-linked allocations, and bundle-portable budget history.
19. Local recurring task rules with duplicate-safe catch-up generation on workspace open and generated-task provenance.
20. Local project reporting with burndown, burnup, weekly velocity, 28-day utilization, and WhatsApp-ready summary text.
21. A filtered month calendar view derived from task start dates, due dates, and milestones.
22. Offline CSV report export that packages summary, trend, utilization, and calendar sections from local data only.
23. Content-addressed project and task attachments stored locally outside SQLite and portable through `.900proj` bundles.
24. RTL document and shell direction for Arabic.
25. Additional built-in templates for Construction, Agriculture, and Government delivery workflows.
26. Native desktop file dialogs for workspace selection, attachment picking, backup paths, bundle transfer paths, and PDF/CSV export paths.
27. Grouped import-conflict summaries with localized reason labels and guidance on top of the existing no-partial-write merge model.
28. Backend-owned attachment open and reveal flows that launch the stored blob in the system app or containing folder without exposing a generic shell path API.
29. Automatic orphaned-blob cleanup for the attachment content store during attachment deletion and workspace open.
30. CI validation that runs on pull requests to `main` plus post-merge `main` pushes, avoiding duplicate sprint-branch workflow runs while keeping mainline smoke coverage.
31. GitHub Actions CI and release workflows refreshed onto current Node 24-based action releases to clear the earlier runner deprecation warnings.
32. A maintainer-facing merge guard script that waits for PR checks, performs the squash merge only after green, and watches the matching post-merge `main` CI run by merge commit SHA.
33. Backend integrity guards for task hierarchy cycles, dependency cycles, active-timer deletion, attachment/task references, backup destinations, and bundle manifest/schema compatibility.
34. Local verification that runs frontend tools through local `node_modules/.bin` binaries by default while preserving package-manager runner overrides for pinned `pnpm` and npm paths.
35. In-app bundle-import conflict resolution actions with explicit keep-local or use-incoming retry flows, reviewed conflict fingerprint validation, directional delete-vs-edit details, backend-generated field-level side-by-side conflict summaries, local record focus actions, transactional resolution application, and local merge-resolution logging.
36. Frontend-localized conflict field labels keyed by backend `field` identifiers, plus attachment-specific open and show-in-folder actions for live local attachment conflicts directly from the import review drawer.
37. Deleted-task attachment reassignment controls that keep stale attachment links visible, allow reassignment to a live task or project level, and record the resulting update through the same attachment `change_log` contract.
38. A release workflow that builds Linux, macOS, Windows online, and Windows offline-WebView2 variants separately, stages deterministic release manifests, and can create or update a draft GitHub release.
39. Optional signed updater artifact generation plus static `latest.json` publication for Linux, macOS, and the preferred Windows NSIS updater path when signing secrets are configured.
40. Inline local attachment preview plus incoming-side bundle attachment inspection inside the import conflict drawer, with backend-generated preview payloads and reviewed temporary materialization for incoming open and reveal actions.
41. An in-app updater status, check, install, and restart surface for signed desktop builds, with explicit disabled-state messaging for unsigned/dev builds and the offline Windows installer variant.
42. Optional macOS code-signing and notarization plumbing in the release workflow, supporting Apple ID or App Store Connect API-key authentication when maintainer credentials are configured.
43. Release publish-asset verification that checks per-variant manifests, artifact checksums and sizes, `release-index.json`, and `latest.json` before a draft GitHub release upload proceeds.
44. Side-by-side attachment conflict comparison during bundle import review, with shared local/incoming preview loading, localized review cues, and changed-field chips derived from the backend conflict payload.
45. Attachment-only hybrid import resolutions that can keep the local file while applying incoming name/task placement, or use the incoming file while preserving the local attachment details, all under the existing reviewed conflict fingerprint validation.
46. Grouped import-conflict toolbars that can now apply attachment-only file-level bulk actions to eligible live attachment edit conflicts without writing invalid selections onto other conflict types in the same reason bucket.
47. Unresolved-first import conflict review that can hide already-selected conflicts, collapse fully resolved reason groups, and switch back to the full review queue without changing the explicit per-conflict resolution payload.
48. Reversible import-review selections that can clear one conflict, one reason group, or the whole reviewed selection set without closing the current report or widening the backend merge contract.
49. A selected-only import review queue that isolates already-chosen conflicts and reason groups so maintainers can audit the exact retry payload without introducing backend session state or a second resolution contract.
50. Strategy summary chips plus per-conflict selected-action badges that make the pending import retry payload auditable at a glance, still derived from the same explicit resolution map and retry payload builder.
51. Frontend-derived import review focus filters that let maintainers narrow the current review queue by entity type and attachment-specific capabilities without changing the backend conflict contract or retry payload shape.
52. Maintainer-facing import review handoff copy and backend-written JSON export derived from the same reviewed conflict payload, explicit resolution map, and retry-fingerprint metadata already required by the merge flow.
53. Keyboard-first import-review semantics with deterministic focus fallback, live queue-status announcements, and explicit accessible labels across queue modes, group actions, conflict actions, and attachment preview controls.
54. A repo-owned transfer fixture library with a Rust generator, maintainer smoke entrypoint, and public round-trip, attachment-conflict, and stale-attachment repair scenarios that materialize on demand into `artifacts/transfer-fixtures/`.
55. A repo-owned release evidence ledger that maps staged release manifests, verified publish assets, rollback drill pointers, and supporting transfer-fixture evidence into `release-publish/release-evidence-ledger.json`.
56. A repo-owned performance gate harness that materializes ignored scale fixtures under `artifacts/performance-gates/` and writes a machine-readable `report.json` covering large workspace reads, large import-conflict generation, bounded attachment preview latency, and offline PDF/CSV/bundle exports.
57. A maintainer handoff pack that consolidates architecture, validation, release, rollback, and triage entrypoints for open-source takeover.
58. A backend-owned, redacted support-bundle export that packages safe app/workspace summaries, repo-evidence pointers, and warning diagnostics for public issue reports.
59. A workspace-integrity audit that reports structural task, dependency, attachment, timer, and time-entry issues while exposing only one explicit deterministic repair path for orphaned attachment blobs.
60. A repo-owned compatibility matrix that validates workspace schema versions 1 through 5, bundle schema versions 1 through 5, and the one explicit unsupported schema-1 legacy recurring-rule migration case.
61. A repo-owned issue reproduction kit command that packages one public-safe support bundle, copied public-safe repo evidence, and explicit missing-evidence notes into issue-ready JSON and Markdown artifacts.
62. A repo-owned release witness pack command that packages the release evidence ledger, staged manifests, publish-manifest deltas, updater provenance, a derived boundary report, and optional supplied GitHub release state into one auditable folder.
63. A repo-owned recovery and durability drill command that reruns compatibility validation and then records recoverable, blocked, and manual-intervention recovery outcomes, including the explicit orphan-blob repair-bounded path, in `artifacts/recovery-drill/report.json`.
64. A contributor-safe starter lane that routes first contributions through repo-owned fixture, validation, and public-safe issue-handoff paths while making maintainer-only trust boundaries explicit.
65. A maintainer evidence freshness guard that drift-checks the handoff, ops, validation, issue-kit, release-witness, recovery, and roadmap docs against the current repo-owned command surface and artifact paths.
66. A repo-owned recovery incident fixture pack that turns Sprint 51 drill outcomes into public-safe recoverable, blocked, and manual-intervention replay cases under `artifacts/recovery-incident-fixtures/`.
67. A repo-owned contributor validation sandbox that maps docs-only, fixture-refresh, evidence-rerun, and baseline-closeout work onto exact public-safe commands and artifact paths.
68. A repo-owned durability stewardship guide and maintainer checker for backup rotation, restore-verification cadence, `.900proj` retention, and issue-safe recovery evidence handling for long-lived offline workspaces.
69. Repo-owned validation receipts so contributors and maintainers can hand over exact profile, command, artifact, and caveat evidence without reconstructing it from chat or CI.
70. A repo-owned fixture provenance ledger so contributors and maintainers can see which command owns each public-safe artifact family before dossier packaging builds on top of it.
71. A repo-owned public review dossier pack that composes validation receipts, issue-kit or fixture-family context, compatibility, performance, release, and recovery evidence into one public-safe reviewer handoff without widening runtime authority.
72. A repo-owned continuation-status contract and post-polish additional-scope roadmap that advances the active sprint note, roadmap status markers, and maintainer evidence-freshness guard together.
73. Focused frontend helper coverage for support-bundle output validation, import-review handoff path derivation, and workspace-integrity audit display and repair affordances inside the maintainer-facing transfer surface.
74. An explicit `macos-intel` release variant on `macos-13`, with publish verification, release witness packaging, workflow secret scoping, and `latest.json` coverage across both maintained Darwin updater targets.
75. Project-local work calendars, holiday rules, and per-member capacity profiles that drive utilization reporting, calendar non-working-day highlighting, portable bundle transfer, and offline report exports from the same persisted schedule contract.
76. Budget actuals and expense tracking with category-level spend/variance math, donor-linked and unlinked actuals, portable `.900proj` transfer coverage, and offline CSV/PDF/report snapshot export from the same integer-only local budget model.
77. A print-ready Rust PDF layout engine that can export either a report-only PDF or a full project PDF pack with report, task-list, board, and timeline pages from the same local data contracts.
78. A repo-owned final closeout surface that leaves no active continuation slice and drift-checks the README, roadmap set, maintainer handoff docs, local validation notes, and Sprint 67 closeout note from one centralized status contract.
79. A repo-owned temp-artifact hygiene command plus verifier auto-cleanup policy for `900project-*` temp targets, with opt-in target retention when a maintainer intentionally needs to reuse one explicit `CARGO_TARGET_DIR`.
80. A repo-owned artifact-hygiene command plus ignore policy for repo-local generated evidence under `artifacts/`, `release-downloads/`, `release-publish/`, `release-witness/`, and repo-root `.tmp-release-witness-*`, while preserving tracked content and workspace-state directories.
81. A warning-free attachment-preview and import-conflict preview validation baseline so `svelte-check`, Vite builds, and `./scripts/verify-local.sh` no longer carry the old self-closing iframe warnings from `src/App.svelte`.
82. A repo-owned duplicate-copy hygiene command that flags untracked `* 2.*` and `* 3.*` shadows of tracked repo files, classifies identical versus divergent copies, and keeps `./scripts/verify-local.sh` from trusting a stale working tree.
83. Apache-2.0 licensing, public governance, support, security, and conduct metadata, plus a release boundary guard that verifies GitHub workflow `node scripts/...` references point at scripts that exist in the repository.
84. Release-facing app shell polish that removes stale sprint labels, improves dense operational layout behavior, and reports non-Tauri browser/dev-server runtime state clearly for public contributors.
85. A repo-owned release-candidate preflight that verifies `v0.1.0` version/tag consistency, public metadata, release workflow inputs, release boundary status, and maintainer-controlled public visibility before the first tag is created.
86. First-screen release identity consistency that shows a compact `v0.1.0` badge with the create/open workspace shell before any workspace is open.

## Core Decisions Already Locked

- **Framework stack:** Tauri v2 + Svelte 5 + Rust.
- **Database:** SQLite with SQLCipher support via `rusqlite`'s vendored SQLCipher feature.
- **Package manager:** `pnpm`.
- **Sync model:** append-only `change_log` with deterministic merge foundations.
- **PDF export:** generated in Rust, not via WebView printing.
- **Windows packaging:** dual NSIS installers:
  - Online installer under the normal size budget.
  - Separate offline installer bundling the full WebView2 runtime.

## Planned Repository Shape

- `src/`: frontend application.
- `src-tauri/`: Rust/Tauri application and database services.
- `docs/architecture/`: system overviews, repo layout, and implementation notes.
- `docs/adr/`: architecture decision records.
- `.github/workflows/`: CI and release automation.
- `tests/`: frontend, Rust, and end-to-end test scaffolding.

## Working Principles

- Avoid network-required product assumptions.
- Keep queryable concepts as first-class schema columns, not ad hoc JSON blobs.
- Preserve forward compatibility for export/import and future peer-to-peer sync.
- Prefer explicit interfaces and predictable data contracts over implicit behavior.
- Treat performance budgets as product requirements, not cleanup work.

## Documentation Index

- [License](LICENSE)
- [Notice](NOTICE)
- [Code of conduct](CODE_OF_CONDUCT.md)
- [Governance](GOVERNANCE.md)
- [Support](SUPPORT.md)
- [Security policy](SECURITY.md)
- [Contribution guide](CONTRIBUTING.md)
- [Community contributor starter kit](docs/contributors/starter-kit.md)
- [Contributor validation sandbox](docs/contributors/validation-sandbox.md)
- [Learnings log](LEARNINGS.md)
- [Architecture overview](docs/architecture/overview.md)
- [Core entities and search architecture](docs/architecture/core-entities-and-search.md)
- [Task list and Kanban architecture](docs/architecture/task-list-and-kanban.md)
- [Read-only Gantt architecture](docs/architecture/read-only-gantt.md)
- [Interactive Gantt and dependency architecture](docs/architecture/interactive-gantt-and-dependencies.md)
- [Print-ready PDF layout architecture](docs/architecture/print-ready-pdf-layouts.md)
- [Time tracking, dashboard, and export architecture](docs/architecture/time-tracking-dashboard-and-export.md)
- [Backup, export/import, and merge architecture](docs/architecture/backup-export-import-and-merge.md)
- [MVP hardening and release foundations](docs/architecture/mvp-hardening-and-release.md)
- [Recurrence and budget architecture](docs/architecture/recurrence-and-budgets.md)
- [Reporting and calendar architecture](docs/architecture/reporting-and-calendar.md)
- [Attachments and globalization architecture](docs/architecture/attachments-and-globalization.md)
- [Repository layout](docs/architecture/repo-layout.md)
- [Post-v1.1 polish roadmap](docs/roadmaps/post-v1.1-polish.md)
- [Post-v1.1 execution plan](docs/roadmaps/post-v1.1-execution-plan.md)
- [Post-v1.1 implementation map](docs/roadmaps/post-v1.1-implementation-map.md)
- [Post-v1.1 additional scope plan](docs/roadmaps/post-v1.1-additional-scope-plan.md)
- [Local validation notes](docs/process/local-validation.md)
- [Performance gate process notes](docs/process/performance-gates.md)
- [Compatibility matrix process notes](docs/process/compatibility-matrix.md)
- [Support bundle process notes](docs/process/support-bundles.md)
- [Recovery and durability drill process notes](docs/process/recovery-durability-drill.md)
- [Durability stewardship guide](docs/process/durability-stewardship.md)
- [Fixture provenance ledger](docs/process/fixture-provenance-ledger.md)
- [Review dossier pack](docs/process/review-dossier-pack.md)
- [Validation receipts process notes](docs/process/validation-receipts.md)
- [Temp artifact hygiene](docs/process/temp-artifact-hygiene.md)
- [Repo artifact hygiene](docs/process/repo-artifact-hygiene.md)
- [Duplicate copy hygiene](docs/process/duplicate-copy-hygiene.md)
- [Recovery incident fixture process notes](docs/process/recovery-incident-fixtures.md)
- [Transfer fixture process notes](docs/process/transfer-fixtures.md)
- [Workspace integrity audit process notes](docs/process/workspace-integrity-audits.md)
- [Maintainer handoff pack](docs/maintainers/handoff-pack.md)
- [Maintainer evidence freshness guide](docs/maintainers/evidence-freshness.md)
- [Maintainer issue reproduction kits](docs/maintainers/issue-reproduction-kits.md)
- [Maintainer issue triage guide](docs/maintainers/issue-triage.md)
- [Release process](docs/process/release.md)
- [Release witness pack](docs/process/release-witness-pack.md)
- [Release rollback drill](docs/process/release-rollback-drill.md)
- [Sprint workflow](docs/process/sprint-workflow.md)
- [Sprint 2 implementation notes](docs/sprints/sprint-2-core-entities-search.md)
- [Sprint 3 implementation notes](docs/sprints/sprint-3-list-kanban.md)
- [Sprint 4 implementation notes](docs/sprints/sprint-4-readonly-gantt.md)
- [Sprint 5 implementation notes](docs/sprints/sprint-5-time-tracking-dashboard.md)
- [Sprint 6 implementation notes](docs/sprints/sprint-6-backup-export-import.md)
- [Sprint 7 implementation notes](docs/sprints/sprint-7-mvp-hardening.md)
- [Sprint 8 implementation notes](docs/sprints/sprint-8-interactive-gantt.md)
- [Sprint 9 implementation notes](docs/sprints/sprint-9-recurrence-and-budgets.md)
- [Sprint 10 implementation notes](docs/sprints/sprint-10-reporting-and-calendar.md)
- [Sprint 11 implementation notes](docs/sprints/sprint-11-attachments-i18n-rtl.md)
- [Sprint 12 implementation notes](docs/sprints/sprint-12-file-dialogs-import-polish.md)
- [Sprint 13 implementation notes](docs/sprints/sprint-13-attachment-preview-and-gc.md)
- [Sprint 14 implementation notes](docs/sprints/sprint-14-ci-dedup-and-workflow-hygiene.md)
- [Sprint 15 implementation notes](docs/sprints/sprint-15-actions-runtime-refresh.md)
- [Sprint 16 implementation notes](docs/sprints/sprint-16-manual-merge-guard.md)
- [Sprint 17 implementation notes](docs/sprints/sprint-17-integrity-validation-hardening.md)
- [Sprint 18 implementation notes](docs/sprints/sprint-18-inapp-import-conflict-resolution.md)
- [Sprint 19 implementation notes](docs/sprints/sprint-19-conflict-detail-ux.md)
- [Sprint 20 implementation notes](docs/sprints/sprint-20-attachment-conflict-actions.md)
- [Sprint 21 implementation notes](docs/sprints/sprint-21-attachment-reassignment.md)
- [Sprint 22 implementation notes](docs/sprints/sprint-22-release-automation.md)
- [Sprint 23 implementation notes](docs/sprints/sprint-23-attachment-preview-inspection.md)
- [Sprint 24 implementation notes](docs/sprints/sprint-24-updater-client-integration.md)
- [Sprint 25 implementation notes](docs/sprints/sprint-25-macos-notarization-plumbing.md)
- [Sprint 26 implementation notes](docs/sprints/sprint-26-release-asset-verification.md)
- [Sprint 27 implementation notes](docs/sprints/sprint-27-attachment-conflict-compare.md)
- [Sprint 28 implementation notes](docs/sprints/sprint-28-attachment-hybrid-resolution.md)
- [Sprint 29 implementation notes](docs/sprints/sprint-29-import-conflict-bulk-actions.md)
- [Sprint 30 implementation notes](docs/sprints/sprint-30-import-review-unresolved-filter.md)
- [Sprint 31 implementation notes](docs/sprints/sprint-31-import-selection-reset.md)
- [Sprint 32 implementation notes](docs/sprints/sprint-32-import-review-selected-filter.md)
- [Sprint 33 implementation notes](docs/sprints/sprint-33-import-selection-audit-summary.md)
- [Sprint 34 implementation notes](docs/sprints/sprint-34-import-review-focus-filters.md)
- [Sprint 35 implementation notes](docs/sprints/sprint-35-import-review-handoff-export.md)
- [Sprint 36 implementation notes](docs/sprints/sprint-36-maintainer-verified-notarized-macos-release.md)
- [Sprint 37 implementation notes](docs/sprints/sprint-37-release-rehearsal-and-recovery-hardening.md)
- [Sprint 38 implementation notes](docs/sprints/sprint-38-attachment-preview-depth-and-fallback-diagnostics.md)
- [Sprint 39 implementation notes](docs/sprints/sprint-39-import-review-accessibility-and-keyboard-flow.md)
- [Sprint 40 implementation notes](docs/sprints/sprint-40-import-and-transfer-fixture-library.md)
- [Sprint 41 implementation notes](docs/sprints/sprint-41-release-evidence-ledger-and-rollback-drill.md)
- [Sprint 42 implementation notes](docs/sprints/sprint-42-scale-performance-gates.md)
- [Sprint 43 implementation notes](docs/sprints/sprint-43-open-source-maintainer-handoff-pack.md)
- [Sprint 44 implementation notes](docs/sprints/sprint-44-safe-support-bundle-and-diagnostics.md)
- [Sprint 45 implementation notes](docs/sprints/sprint-45-workspace-integrity-audit-and-repair-drill.md)
- [Sprint 46 implementation notes](docs/sprints/sprint-46-schema-evolution-and-compatibility-matrix.md)
- [Sprint 47 implementation notes](docs/sprints/sprint-47-capability-and-secret-boundary-regression-pack.md)
- [Sprint 48 implementation notes](docs/sprints/sprint-48-maintainer-rotation-drill-and-ops-kit.md)
- [Sprint 49 implementation notes](docs/sprints/sprint-49-issue-reproduction-kits.md)
- [Sprint 50 implementation notes](docs/sprints/sprint-50-release-witness-and-provenance-pack.md)
- [Sprint 51 implementation notes](docs/sprints/sprint-51-recovery-and-durability-drill.md)
- [Sprint 52 implementation notes](docs/sprints/sprint-52-community-contributor-starter-kit.md)
- [Sprint 53 implementation notes](docs/sprints/sprint-53-evidence-freshness-guard.md)
- [Sprint 54 implementation notes](docs/sprints/sprint-54-recovery-incident-fixture-pack.md)
- [Sprint 55 implementation notes](docs/sprints/sprint-55-contributor-validation-sandbox.md)
- [Sprint 56 implementation notes](docs/sprints/sprint-56-durability-stewardship-guide.md)
- [Sprint 57 implementation notes](docs/sprints/sprint-57-validation-profiles-and-evidence-receipts.md)
- [Sprint 58 implementation notes](docs/sprints/sprint-58-fixture-provenance-ledger.md)
- [Sprint 59 implementation notes](docs/sprints/sprint-59-public-review-dossier-pack.md)
- [Sprint 60 implementation notes](docs/sprints/sprint-60-post-polish-lane-reset.md)
- [Sprint 61 implementation notes](docs/sprints/sprint-61-maintainer-surface-frontend-regression-coverage.md)
- [Sprint 62 implementation notes](docs/sprints/sprint-62-macos-release-variant-expansion.md)
- [Sprint 63 implementation notes](docs/sprints/sprint-63-work-calendars-and-capacity-profiles.md)
- [Sprint 64 implementation notes](docs/sprints/sprint-64-budget-actuals-and-expense-tracking.md)
- [Sprint 65 implementation notes](docs/sprints/sprint-65-pointer-drag-drop-and-dependency-visuals.md)
- [Sprint 66 implementation notes](docs/sprints/sprint-66-print-ready-pdf-layout-system.md)
- [Sprint 67 implementation notes](docs/sprints/sprint-67-final-closeout.md)
- [Sprint 68 implementation notes](docs/sprints/sprint-68-temp-artifact-hygiene.md)
- [Sprint 69 implementation notes](docs/sprints/sprint-69-repo-artifact-hygiene.md)
- [Sprint 70 implementation notes](docs/sprints/sprint-70-iframe-warning-cleanup.md)
- [Sprint 71 implementation notes](docs/sprints/sprint-71-duplicate-copy-hygiene.md)
- [Sprint 72 implementation notes](docs/sprints/sprint-72-public-release-foundations.md)
- [Sprint 73 implementation notes](docs/sprints/sprint-73-ui-release-polish.md)
- [Sprint 74 implementation notes](docs/sprints/sprint-74-release-candidate-gate.md)
- [Sprint 75 implementation notes](docs/sprints/sprint-75-first-screen-release-badge.md)
- [ADR 0001: Foundation stack](docs/adr/0001-foundation-stack.md)
- [ADR 0002: Product non-negotiables](docs/adr/0002-product-nonnegotiables.md)
- [ADR 0003: Packaging and security foundations](docs/adr/0003-packaging-and-security-foundations.md)

## Near-Term Milestones

- Post-v1.1 polish now has an explicit roadmap, execution plan, implementation map, and additional-scope continuation plan in `docs/roadmaps/`, covering the completed Sprint 36 through Sprint 67 release, attachment, accessibility, transfer-fixture, release-evidence, performance-gate, maintainer-handoff, support-bundle, workspace-health, compatibility, maintainer-ops, issue-kit, release-witness, recovery-drill, contributor-starter, evidence-freshness, recovery-incident, contributor-validation, durability, validation-receipt, fixture-provenance, review-dossier, continuity-lane-reset, maintainer-frontend-coverage, macOS release-variant, work-calendar, budget-actual, pointer/dependency, print-ready PDF-layout, and final closeout-status slices. There is no active continuation slice. Remaining ordered continuation after Sprint 67: none.
- Sprint 68 is a standalone post-closeout maintainer follow-on that documents and automates repo-prefixed temp-artifact cleanup plus `./scripts/verify-local.sh` auto-hygiene without reopening the ordered continuation lane.
- Sprint 69 is a standalone post-closeout maintainer follow-on that documents and automates repo-local generated artifact cleanup plus ignore-boundary hygiene for release and evidence directories without reopening the ordered continuation lane.
- Sprint 70 is a standalone post-closeout maintainer follow-on that removes the remaining self-closing iframe warnings from the attachment-preview surfaces so the baseline verifier stays warning-free without changing preview behavior.
- Sprint 71 is a standalone post-closeout maintainer follow-on that detects suspicious untracked duplicate-copy shadows of tracked repo files before they can silently pollute validation or reviewer handoff.
- Sprint 72 is a standalone public-release foundation follow-on that adds Apache-2.0 licensing, governance, support, security, conduct, package metadata, and release-workflow script-path validation without reopening product scope.
- Sprint 73 is a standalone public-release polish follow-on that tightens the release-facing app shell, responsive overflow behavior, and non-Tauri local-dev runtime messaging without changing storage or backend contracts.
- Sprint 74 is a standalone first-release gate follow-on that adds `npm run release:candidate` so maintainers can prove `v0.1.0` version/tag, public metadata, workflow, boundary, and visibility readiness before changing repo visibility or creating the tag.
- Sprint 75 is a standalone first-screen release identity follow-on that shows `v0.1.0` in the create/open workspace shell before tagging without changing workspace behavior or release automation.

## Delivery Workflow

- Every sprint runs on its own `codex/sprint-*` branch.
- Before starting a sprint, read [LEARNINGS.md](LEARNINGS.md) and the relevant docs under `docs/`.
- During a sprint, update user-facing and developer-facing docs alongside code changes.
- At sprint close, run the agreed checks with `./scripts/verify-local.sh`, commit with a human-readable message, push the sprint branch, open the PR to `main`, use `./scripts/merge-sprint-pr.sh <pr-number>` or an equivalent manual wait-before-merge flow, confirm the post-merge `main` run is healthy, delete the sprint branch, and only then start the next sprint branch.

## License

900Project is licensed under the Apache License, Version 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
