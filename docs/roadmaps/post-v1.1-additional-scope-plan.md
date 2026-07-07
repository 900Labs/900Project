# Post-v1.1 Additional Scope Plan

This plan turns the remaining extension lane after Sprint 43 into an execution-ready continuation track for community maintainers. The roadmap already names the scopes. This file focuses on dependencies, boundaries, and what each slice must leave behind so the work remains operable in public.

## Current Continuation Status

- Sprint 50 is complete.
- Sprint 51 is complete.
- Sprint 52 is complete.
- Sprint 53 is complete.
- Sprint 54 is complete.
- Sprint 55 is complete.
- Sprint 56 is complete.
- Sprint 57 is complete.
- Sprint 58 is complete.
- Sprint 59 is complete.
- Sprint 60 is complete.
- Sprint 61 is complete.
- Sprint 62 is complete.
- Sprint 63 is complete.
- Sprint 64 is complete.
- Sprint 65 is complete.
- Sprint 66 is complete.
- Sprint 67 is complete.
- There is no active continuation slice.
- Remaining ordered continuation after Sprint 67: none.

## Entry Assumptions

- Sprint 40 transfer fixtures remain the public reproduction baseline.
- Sprint 41 release evidence remains the source of truth for release and rollback claims.
- Sprint 42 performance gates become the source of truth for scale claims.
- Sprint 43 should consolidate those artifacts into a maintainer handoff pack before the continuation lane starts.

## Continuation Waves

### Wave A: Supportability and Workspace Health

- Sprint 44: safe support bundle and diagnostics
- Sprint 45: workspace integrity audit and repair drill

Rationale:

- Support artifacts come first so future issue reports can point to deterministic evidence instead of screenshots or private machine context.
- Integrity audit follows support export because the support bundle should be able to point at audit output and repair recommendations without copying live workspace content by default.

### Wave B: Compatibility and Trust Boundaries

- Sprint 46: schema evolution and compatibility matrix
- Sprint 47: capability and secret-boundary regression pack

Rationale:

- Compatibility fixtures should land before the boundary pack so maintainers can separate historical-data regressions from permission or secret-scope regressions.
- Boundary regression should validate the expanded maintainer tooling surface introduced in Sprint 44 through Sprint 46, not just the original app runtime.

### Wave C: Maintainer Continuity

- Sprint 48: maintainer rotation drill and ops kit

Rationale:

- The rotation drill is only meaningful after the repo has public support artifacts, health checks, compatibility evidence, and boundary regression commands.

### Wave D: Issue-Ready Handoff

- Sprint 49: issue reproduction kits

Rationale:

- The issue kit is only meaningful after the repo already has a public-safe support bundle, compatible fixture/report evidence, and a maintainer ops baseline that points contributors at the right artifacts.

## Sprint Cards

### Sprint 44: Safe Support Bundle and Diagnostics

- Primary outputs:
  - backend-owned redacted support-bundle generator
  - explicit include/exclude contract
  - safe sample output and public-issue guidance
- Required inputs:
  - release evidence ledger
  - transfer-fixture docs
  - performance-gate report contract
- Review gate:
  - deterministic output from the same input state
  - no workspace rows, attachment blobs, or generic filesystem browsing added by convenience

### Sprint 45: Workspace Integrity Audit and Repair Drill

- Primary outputs:
  - read-only integrity audit entrypoint
  - finding taxonomy for report-only versus repairable issues
  - maintainer repair drill with explicit no-auto-heal boundaries
- Required inputs:
  - support-bundle contract from Sprint 44
  - existing graph and attachment integrity rules
- Review gate:
  - backend tests prove which findings block confidence, which are report-only, and which can be repaired deterministically

### Sprint 46: Schema Evolution and Compatibility Matrix

- Primary outputs:
  - fixture-backed historical workspace and `.900proj` compatibility checks
  - supported-upgrade policy
  - explicit unsupported downgrade notes
- Required inputs:
  - transfer-fixture generation pattern from Sprint 40
  - integrity-audit semantics from Sprint 45
- Review gate:
  - contributors can change migrations or import/export logic and rerun one repo-owned compatibility path to see what support policy they are changing

### Sprint 47: Capability and Secret-Boundary Regression Pack

- Primary outputs:
  - repeatable checks for Tauri capability scope, updater build gating, release-secret confinement, and absence of generic Tauri plugin escape surfaces
  - linked architecture and release notes for each maintained boundary
- Required inputs:
  - support tooling from Sprint 44 through Sprint 46
  - current release and updater workflows
- Review gate:
  - CI or local maintainer output makes boundary widening obvious without requiring a prose-only audit

### Sprint 48: Maintainer Rotation Drill and Ops Kit

- Primary outputs:
  - repo-only maintainer drill with a repo-owned verification command
  - consolidated issue-intake, fixture-selection, validation, release-lookup, rollback, and support-interpretation kit
  - refreshed roadmap pointer for the next work lane
- Required inputs:
  - Sprint 43 handoff pack
  - support bundle, integrity audit, compatibility matrix, and boundary pack
- Review gate:
  - a fresh maintainer can complete the drill using only repo docs, scripts, and public fixtures

### Sprint 49: Issue Reproduction Kits

- Primary outputs:
  - repo-owned issue-kit command that consumes one support bundle plus current-checkout repo evidence
  - issue-template guidance and maintainer issue-kit docs
  - explicit copied-versus-missing evidence reporting in machine-readable and human-readable outputs
- Required inputs:
  - Sprint 44 support-bundle contract
  - Sprint 40 transfer-fixture catalog
  - Sprint 41 release evidence ledger
  - Sprint 42 performance report
  - Sprint 46 compatibility matrix report
- Review gate:
  - a maintainer can produce one public-safe issue handoff folder without copying private workspace content or trusting arbitrary bundle paths

## Cross-Scope Rules

- Keep new diagnostic or repair power backend-owned. Do not widen the shell into a generic filesystem tool just because maintainers want convenience.
- Prefer fixture-backed or machine-readable evidence over checklist prose whenever a claim can drift.
- Add or update `LEARNINGS.md`, sprint notes, and the relevant process docs in the same sprint that changes the maintainer contract.
- Treat every new continuation-scope artifact as public-release-safe by default.

## Exit Condition

The continuation lane is complete only when a new maintainer can:

- collect safe diagnostic evidence,
- assess workspace integrity,
- verify historical compatibility,
- confirm security and release boundaries, and
- assemble one issue-ready public-safe handoff kit, and
- take over routine operations without private chat history.

## Post-Polish Follow-On Lane

After Sprint 49, the next committed additional-scope lane stays narrow and evidence-first:

- Sprint 50: release witness and provenance pack
- Sprint 51: recovery and durability drill
- Sprint 52: community contributor starter kit

These sprints stay downstream of the issue-kit lane and should reuse the repo-owned operations baseline rather than widening runtime authority.

### Sprint 50: Release Witness And Provenance Pack

- Primary outputs:
  - one repo-owned witness pack that captures signed-release facts, publish-manifest deltas, and updater provenance in one machine-readable folder
  - maintainer docs that explain which witness artifacts are derived locally versus fetched from GitHub release state
  - explicit public-safe boundaries for release witness material so secret-bearing environment state never becomes part of the pack
- Required inputs:
  - Sprint 41 release evidence ledger
  - Sprint 47 release-boundary regression pack
  - Sprint 49 issue-kit discipline for copied versus missing evidence
- Review gate:
  - a maintainer can prove what was published, what changed, and which updater metadata was signed without reconstructing the answer from workflow logs or oral history

### Sprint 51: Recovery And Durability Drill

- Primary outputs:
  - one repo-owned drill that chains backup, import, integrity audit, compatibility validation, and repair boundaries together
  - explicit drill artifacts that show which recovery step passed, which step blocked, and which repair actions were actually allowed
  - maintainer docs that separate deterministic recovery from report-only corruption cases
- Required inputs:
  - Sprint 45 workspace integrity audit and repair boundary
  - Sprint 46 compatibility matrix
  - Sprint 49 issue-kit and support-bundle handoff path
- Review gate:
  - a maintainer can run one documented recovery flow end to end and tell whether the workspace is recoverable, blocked, or requires manual data intervention without inventing new authority

### Sprint 52: Community Contributor Starter Kit

- Primary outputs:
  - one contributor-facing starter lane for fixture authoring, maintainer validation entrypoints, and safe issue handoff rules
  - a first-contribution checklist grounded in repo-owned scripts, docs, and public-safe artifacts
  - explicit guardrails that tell contributors when to stop and ask for maintainer review instead of widening local authority
- Required inputs:
  - Sprint 40 transfer fixtures
  - Sprint 48 maintainer handoff and rotation drill
  - Sprint 49 issue reproduction kits
- Review gate:
  - a new contributor can add or update one public fixture or maintainer-safe validation path using repo docs alone, without relying on private chat history or maintainer-specific machine state

## Post-Sprint-59 Additional Scope Lane

Sprint 50 through Sprint 59 now form the proven continuation baseline. Sprint 60 is complete as the first additional-scope slice after that lane, Sprint 61 is complete as the maintainer frontend-coverage slice, Sprint 62 is complete as the macOS release-variant slice, Sprint 63 is complete as the portable schedule slice, Sprint 64 is complete as the budget-actual slice, Sprint 65 is complete as the pointer/dependency slice, Sprint 66 is complete as the print-ready PDF slice, Sprint 67 is complete as the final closeout-status and drift-guard slice, and no additional ordered continuation remains after Sprint 67.

### Wave E: Lane Reset And Maintainer-Surface Coverage

- Sprint 60: post-polish lane reset and additional-scope planning
- Sprint 61: maintainer-surface frontend regression coverage

Rationale:

- Sprint 60 lands first because the repo should not carry stale active-sprint markers into the next additional-scope wave.
- Sprint 61 follows immediately because several maintainer-facing shell flows are still documented as relying mostly on broad typecheck/build coverage.

### Wave F: Release Platform Breadth

- Sprint 62: macOS release variant expansion

Rationale:

- The release docs already call out the current arm64-only macOS automation as a bounded follow-on gap. It should become explicit before later product-depth work widens platform expectations.

### Wave G: Explicit Product-Contract Gaps

- Sprint 63: work calendars and capacity profiles
- Sprint 64: budget actuals and expense tracking
- Sprint 65: pointer drag/drop and dependency visuals
- Sprint 66: print-ready PDF layout system

### Wave H: Final Lane Closeout

- Sprint 67: final closeout

Rationale:

- These four slices address explicit “not yet modeled” product limits already named in the reporting, budget, task-board, Gantt, and PDF architecture docs.
- Sequencing them after Sprint 62 keeps release-surface drift contained before the next product-facing lane begins.
- Sprint 63 goes first because it replaces the last hidden schedule assumptions with portable state that later reporting, budget, and PDF slices can reuse.
- Sprint 64 should build on Sprint 63’s schedule-aware report and bundle contract so actual-versus-plan evidence stays in one offline handoff path.
- Sprint 65 should wait until the schedule and budget payloads stabilize, then layer pointer and dependency visuals on the existing deterministic mutation model rather than racing schema churn.
- Sprint 66 should close the lane last, after the schedule, budget, board, and timeline payloads have settled enough to make a print-ready Rust layout contract durable.
- Sprint 67 should land immediately after Sprint 66 merges so the maintainer surface stops advertising an active slice once the committed lane is already complete.

## Standalone Follow-On After Lane Closeout

The ordered continuation lane remains closed after Sprint 67. Sprint 68 through Sprint 72 are standalone maintainer-operability and public-readiness follow-ons that tighten local workflow hygiene, baseline validation quality, and public repository foundations without reopening product scope.

### Sprint 68: Temp Artifact Hygiene

- Primary outputs:
  - repo-owned `maintainer:temp-hygiene` command with report and bounded delete modes for `900project-*` temp artifacts
  - `verify-local.sh` auto-cleanup for the auto-created verifier target directory, with explicit opt-in retention for deliberate reruns
  - maintainer docs and issue-triage guidance that treat disk pressure and stale repo temp artifacts as one bounded repo-owned troubleshooting lane
- Required inputs:
  - Sprint 67 closeout state
  - current local-validation guidance around disk pressure and reused `CARGO_TARGET_DIR`
  - maintainer routing docs
- Review gate:
  - maintainers can diagnose and clean repo-prefixed temp artifacts from one JSON report without widening into generic cache cleanup or contradicting the closed ordered-lane status

### Sprint 69: Repo Artifact Hygiene

- Primary outputs:
  - repo-owned `maintainer:artifact-hygiene` command with report and bounded delete modes for generated repo-local evidence and release directories
  - ignore coverage for generated `release-downloads/`, `release-publish/`, `release-witness/`, and repo-root `.tmp-release-witness-*` paths
  - maintainer docs and issue-triage guidance that treat repo-local generated artifact cleanup as one bounded repo-owned troubleshooting lane
- Required inputs:
  - Sprint 68 temp-artifact hygiene route
  - fixture and release artifact ownership already documented in maintainer docs
  - current `.gitignore` and local-validation guidance
- Review gate:
  - maintainers can diagnose and clean repo-local generated artifact buildup from one JSON report without widening into source-tree deletion, workspace-state cleanup, or tracked-content removal

### Sprint 70: Iframe Warning Cleanup

- Primary outputs:
  - explicit closing tags for the five warning-producing attachment-preview and import-conflict preview `iframe` tags in `src/App.svelte`
  - current-status docs and maintainer continuity pointers that move the latest standalone follow-on marker to Sprint 70
  - validation notes proving the old five-warning Svelte baseline is gone from `svelte-check`, Vite build, and `./scripts/verify-local.sh`
- Required inputs:
  - Sprint 69 repo-artifact hygiene closeout state
  - existing attachment-preview and import-conflict preview behavior
  - current maintainer docs that still treat the iframe warnings as baseline noise
- Review gate:
  - maintainers can run the normal frontend validation path without the old iframe-warning noise, and the repo status surface clearly treats Sprint 70 as the latest standalone follow-on instead of Sprint 69

### Sprint 71: Duplicate Copy Hygiene

- Primary outputs:
  - repo-owned `maintainer:duplicate-copy-hygiene` command with report mode plus bounded delete modes for suspicious untracked `* 2.*` and `* 3.*` shadows of tracked repo files
  - local-validation and verifier integration that fails when duplicate-copy shadows remain in the working tree
  - current-status docs and maintainer continuity pointers that move the latest standalone follow-on marker to Sprint 71
- Required inputs:
  - Sprint 70 warning-free verifier baseline
  - existing `LEARNINGS.md` guidance about stale duplicate-copy artifacts
  - current maintainer docs that route temp and artifact cleanup but not source-tree duplicate-copy hygiene
- Review gate:
  - maintainers can prove from one repo-owned command whether suspicious duplicate-copy shadows are present, whether they are identical or divergent, and whether cleanup stayed within the reviewed tracked-canonical boundary

### Sprint 72: Public Release Foundations

- Primary outputs:
  - Apache-2.0 `LICENSE` and `NOTICE`
  - root `CODE_OF_CONDUCT.md`, `GOVERNANCE.md`, `SUPPORT.md`, and `SECURITY.md`
  - public repository metadata in `package.json` and `src-tauri/Cargo.toml`
  - release workflow publish steps aligned with `scripts/release/release-publish-assets.js`
  - release boundary regression coverage for workflow script-path references
  - public-ready README, contributing, release, local-validation, and maintainer handoff docs
- Required inputs:
  - Sprint 71 duplicate-copy hygiene baseline
  - existing release publish script and release boundary regression pack
  - current public contributor and maintainer handoff docs
- Review gate:
  - maintainers can validate from one focused release boundary test path that workflow `node scripts/...` references point at existing repo scripts and that public docs route support/security reports without private evidence leakage

## Sprint 60: Post-Polish Lane Reset And Additional-Scope Planning

- Primary outputs:
  - refreshed README, roadmap, maintainer continuity docs, and active sprint note
  - centralized active-sprint continuity tokens in the evidence-freshness guard
  - one committed Sprint 61 through Sprint 66 plan instead of scattered follow-on notes
- Required inputs:
  - Sprint 59 closeout note
  - current roadmap set
  - evidence-freshness guard
- Review gate:
  - the repo no longer advertises Sprint 59 as active outside historical sprint notes
  - docs and the drift checker agree on the active sprint and remaining ordered continuation

## Sprint 61: Maintainer-Surface Frontend Regression Coverage

- Primary outputs:
  - dedicated frontend regression coverage for support-bundle export path validation and suggestion behavior
  - import-review handoff output-path derivation coverage
  - workspace-integrity audit display and repair helper coverage
  - any minimal helper extraction required to keep those flows testable
  - validation docs that name the focused coverage clearly
- Required inputs:
  - Sprint 44 support-bundle route
  - Sprint 45 integrity-audit shell surface
  - Sprint 35 import-review handoff export contract
- Review gate:
  - maintainer-facing transfer and integrity flows no longer rely only on global typecheck/build coverage to claim stability

## Sprint 62: macOS Release Variant Expansion

- Primary outputs:
  - an explicit `macos-intel` release variant contract on `macos-13`
  - publish verification, `latest.json`, and witness-pack support for that variant
  - release docs that explain the maintained naming, staging, updater-target, and validation rules
- Required inputs:
  - current release workflow and publish verifier
  - Sprint 50 release witness contract
  - current macOS notarization and signing notes
- Review gate:
  - maintainers can stage and verify the additional macOS artifact path without ad hoc artifact surgery, ambiguous naming, or silent loss of one maintained Darwin updater target

## Sprint 63: Work Calendars And Capacity Profiles

- Primary outputs:
  - workspace-local work-calendar and capacity-profile contract
  - reporting and calendar logic that uses the new portable schedule assumptions
  - export/import and docs coverage for the new model
- Required inputs:
  - Sprint 10 reporting and calendar surfaces
  - Sprint 5 time-entry foundation
  - existing recurring and date-based task fields
- Review gate:
  - maintainers can explain exactly which non-working days and capacity rules the reports used from local data alone
- Carry-forward requirement:
  - promote schedule assumptions into the shared report snapshot and bundle payload so Sprint 64 through Sprint 66 do not need a second schedule-only data path

## Sprint 64: Budget Actuals And Expense Tracking

- Primary outputs:
  - local expense-entry model
  - project, category, and donor-linked actual-versus-plan reporting
  - portable CSV/PDF/export/import coverage for actuals
- Required inputs:
  - Sprint 9 budget planning model
  - Sprint 10 reporting/export surfaces
  - current donor-linked allocation semantics
- Review gate:
  - budget math remains integer-exact and portable through bundle transfer and offline reporting
- Carry-forward requirement:
  - extend the same report/export surfaces that Sprint 63 made schedule-aware so variance evidence stays portable and reviewable in one handoff flow

## Sprint 65: Pointer Drag/Drop And Dependency Visuals

- Primary outputs:
  - optional pointer drag/drop for Kanban on top of the current keyboard flow
  - richer dependency rendering and direct-manipulation cues in the Gantt surface
  - focused regression and accessibility notes
  - App-level regression coverage for window pointer lifecycle and SVG dependency selection
- Required inputs:
  - Sprint 3 ordering model
  - Sprint 8 dependency authoring and interactive Gantt contract
  - Sprint 39 accessibility baseline
- Review gate:
  - pointer ergonomics do not replace the existing accessible baseline or create a second backend mutation model
- Execution checkpoint:
  - if board filters or search hide project tasks, the shell should disable pointer drag rather than pretending a partial visible subset is safe to persist as global order
- Execution checkpoint:
  - Gantt dependency visuals should derive from existing dependency type, lag, and critical-path facts so Sprint 66 can print the same semantics without a second visual-only data model
- Carry-forward requirement:
  - keep board and Gantt presentation layered on the same ordering, dependency, and history contracts that Sprint 66 will later print from Rust-owned layouts

## Sprint 66: Print-Ready PDF Layout System

- Primary outputs:
  - a richer Rust PDF layout system for lists, boards, timelines, and report packs
  - shared print theme and pagination rules
  - updated docs and sample artifacts for the expanded offline PDF contract
- Required inputs:
  - Sprint 5 Rust PDF exporter
  - current report and export surfaces
  - Sprint 59 review-dossier and Sprint 50 witness-pack evidence expectations for PDF handoff
  - Sprint 65 App-level board and dependency regression coverage
- Review gate:
  - PDF output becomes materially closer to the original print-ready goal without introducing WebView printing or network dependence
- Carry-forward requirement:
  - consume the stabilized schedule, budget-actual, board, and timeline payloads from Sprint 63 through Sprint 65 instead of inventing a print-only document model

## Sprint 67: Final Closeout

- Primary outputs:
  - refreshed closeout-status wording across `README.md`, the roadmap set, maintainer continuity docs, and `docs/process/local-validation.md`
  - one final Sprint 67 note that records the closeout and validation
  - centralized no-active-continuation status tokens in `scripts/maintainers/evidence-freshness.js`
- Required inputs:
  - merged Sprint 66 status note
  - current roadmap and maintainer docs
  - evidence-freshness guard and test coverage
- Review gate:
  - the repo no longer advertises Sprint 66 or any other slice as active
  - docs and the drift checker agree that there is no active continuation slice and that `Remaining ordered continuation after Sprint 67: none.` is the final state

## Historical Continuation Reference

### Sprint 53: Evidence Freshness Guard

- Primary outputs:
  - one repo-owned drift check for maintainer docs, expected artifact paths, and machine-readable evidence names
  - clear failure output when a doc points at an artifact that the current repo-owned commands no longer emit
  - continuity notes that explain when to refresh docs versus when to refresh a generated artifact contract
- Required inputs:
  - Sprint 48 rotation drill and ops kit
  - Sprint 49 issue-kit evidence map
  - Sprint 50 release witness artifact map
  - Sprint 51 recovery drill artifact map
- Review gate:
  - a contributor can rename or move a maintainer artifact only if the drift check and the touched docs are updated together

### Sprint 54: Recovery Incident Fixture Pack

- Primary outputs:
  - sanitized fixture-backed recovery cases for recoverable, blocked, and manual-intervention outcomes
  - a small replay path that points maintainers at the right drill artifacts and owning docs
  - explicit provenance notes for any generated corruption fixture so contributors know what is synthetic
- Required inputs:
  - Sprint 40 transfer fixtures
  - Sprint 45 integrity-audit taxonomy
  - Sprint 51 recovery and durability drill
- Review gate:
  - maintainers can reproduce one tricky recovery-state report from repo-owned fixtures alone instead of recreating corruption manually

### Sprint 55: Contributor Validation Sandbox

- Primary outputs:
  - one narrow contributor-safe validation lane for fixture refreshes, docs updates, and maintainer-safe evidence reruns
  - a first-change checklist that distinguishes contributor-safe commands from maintainer-only release paths
  - explicit stop-and-ask guidance before a contributor touches secrets, signing, notarization, or publish-state tooling
- Required inputs:
  - Sprint 52 contributor starter kit
  - Sprint 48 ops kit
  - Sprint 42 performance-gate command set
- Review gate:
  - a first-time contributor can validate one bounded public-safe change without guessing whether a maintainer-only path is required

### Sprint 56: Durability Stewardship Guide

- Primary outputs:
  - a repo-native stewardship guide for backup rotation, restore verification cadence, and exported-bundle retention
  - explicit references back to the recovery drill, issue-kit path, and compatibility matrix as the evidence owners
  - guidance that distinguishes portable-state durability from local machine troubleshooting
- Required inputs:
  - Sprint 46 compatibility matrix
  - Sprint 49 issue reproduction kits
  - Sprint 51 recovery and durability drill
- Review gate:
  - maintainers can answer long-lived-workspace durability questions from repo docs and generated evidence instead of private shell notes

## Completed Continuation Closeout

### Sprint 59: Public Review Dossier Pack

- Primary outputs:
  - one repo-owned public-safe dossier that composes issue-kit, recovery-incident, release-witness, compatibility, and performance evidence pointers
  - explicit copied-versus-missing reporting for each evidence family included in the dossier
- Evidence families that the dossier may compose:
  - one issue-kit or support-bundle path when issue reproduction context is needed
  - `artifacts/validation-receipts/*.json` for the exact validation story
  - `artifacts/transfer-fixtures/catalog.json` for public reproduction context
  - `artifacts/performance-gates/report.json` for scale claims
  - `artifacts/compatibility-matrix/report.json` for schema and bundle support claims
  - `artifacts/recovery-drill/report.json` and `artifacts/recovery-incident-fixtures/report.json` for recovery and durability claims
  - `release-publish/release-evidence-ledger.json` and `release-witness/release-witness.json` when release or provenance is in scope
- Packaging rules:
  - copy only repo-owned public-safe evidence or generated dossier metadata
  - report missing or stale evidence explicitly instead of silently omitting it
  - refuse live workspace databases, attachment blobs, and secret-bearing environment material by default
- Required inputs:
  - Sprint 49 issue reproduction kits
  - Sprint 50 release witness and provenance pack
  - Sprint 57 validation receipts
  - Sprint 58 fixture provenance ledger
- Review gate:
  - a cross-surface bug or change can be handed to an async reviewer in one deterministic public-safe folder without private workspace content
