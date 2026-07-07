# Post-v1.1 Implementation Map

This map turns the remaining post-v1.1 polish lane into concrete maintainer outputs. It sits one level below the roadmap and execution plan: the roadmap says what each sprint is for, and this map says what evidence and repo artifacts each sprint should leave behind.

## Current Entry

- Sprint 50 is merged.
- Sprint 51 is merged.
- Sprint 52 is merged.
- Sprint 53 is merged.
- Sprint 54 is merged.
- Sprint 55 is merged.
- Sprint 56 is merged.
- Sprint 57 is merged.
- Sprint 58 is merged.
- Sprint 59 is merged.
- Sprint 60 is merged.
- Sprint 61 is merged.
- Sprint 62 is merged.
- Sprint 63 is merged.
- Sprint 64 is merged.
- Sprint 65 is merged.
- Sprint 66 is merged.
- Sprint 67 is complete.
- There is no active continuation slice.
- Remaining ordered continuation after Sprint 67: none.

## Sprint 40: Import and Transfer Fixture Library

- Primary artifacts:
  - Rust fixture-library generator and smoke command
  - generated catalog under `artifacts/transfer-fixtures/`
  - transfer-fixture process docs and provenance notes
- Validation anchor:
  - repo-owned Rust test for fixture generation and smoke
  - maintainer smoke command runnable outside CI
- Out of scope:
  - new runtime merge behavior
  - new backend review cursors
  - generic attachment or file-path inspection APIs

## Sprint 41: Release Evidence Ledger and Rollback Drill

- Primary artifacts:
  - release evidence ledger format
  - rollback drill doc and machine-readable evidence pointers
  - explicit mapping between staged files, manifests, and release publication steps
- Validation anchor:
  - one documented release rehearsal path plus one rollback rehearsal path
- Out of scope:
  - new signing models
  - new release distribution channels

## Sprint 42: Scale and Performance Gates

- Primary artifacts:
  - repeatable scale fixtures
  - documented thresholds for startup, workspace size, and long-running export behavior
  - maintainer commands for rerunning the gates
- Validation anchor:
  - repo-owned commands and documented thresholds, not anecdotal claims
- Out of scope:
  - architectural rewrites for performance that are not proven necessary by the new evidence

## Sprint 43: Open-Source Maintainer Handoff Pack

- Primary artifacts:
  - maintainer handoff pack linked from `README.md`
  - consolidated architecture, validation, release, and triage references
  - continuity notes for future contributors
- Validation anchor:
  - a new maintainer should be able to navigate the repo using the pack alone
- Out of scope:
  - hidden process notes that live only in chat or one machine

## Sprint 44: Safe Support Bundle and Diagnostics

- Primary artifacts:
  - redacted support-bundle contract
  - safe sample output
  - maintainer docs for public-issue-safe diagnostics
- Validation anchor:
  - deterministic bundle output with explicit include/exclude rules
- Out of scope:
  - silent workspace-content export
  - generic archive capabilities from the shell

## Sprint 45: Workspace Integrity Audit and Repair Drill

- Primary artifacts:
  - read-only integrity audit entrypoint
  - repair decision rules
  - maintainer drill doc for health checks and repair boundaries
- Validation anchor:
  - backend tests for report-only versus repairable findings
- Out of scope:
  - silent auto-heal behavior
  - ambiguous repair actions with no deterministic outcome

## Sprint 46: Schema Evolution and Compatibility Matrix

- Primary artifacts:
  - compatibility fixtures for historical workspace and bundle versions
  - supported-upgrade policy doc
  - explicit unsupported downgrade notes
- Validation anchor:
  - fixture-backed compatibility checks in repo-owned tests
- Out of scope:
  - speculative sync/mobile protocol work

## Sprint 47: Capability and Secret-Boundary Regression Pack

- Primary artifacts:
  - regression checks for Tauri capabilities, updater states, and release-secret scoping
  - boundary notes linked from architecture/release docs
- Validation anchor:
  - repeatable local or CI checks, not one-off audit prose
- Out of scope:
  - broad new product permissions

## Sprint 48: Maintainer Rotation Drill and Ops Kit

- Primary artifacts:
  - maintainer rotation drill plus one repo-owned verification command
  - repo-owned ops kit for issue intake, validation, release lookup, rollback choice, and support interpretation
  - roadmap refresh pointing future work back to the documented maintainer baseline
- Validation anchor:
  - a fresh maintainer should be able to run the drill from repo docs alone
- Out of scope:
  - any step that still depends on private chat history to explain the repo

## Sprint 49: Issue Reproduction Kits

- Primary artifacts:
  - repo-owned issue reproduction kit command
  - issue-template guidance plus maintainer issue-kit docs
  - machine-readable and human-readable issue handoff outputs with explicit missing-evidence reporting
- Validation anchor:
  - the command should emit one machine-readable status report and deterministic issue-kit artifacts from a supplied support bundle plus the current checkout
- Out of scope:
  - widening the support-bundle contract into a generic archive format
  - copying private workspace content or arbitrary support-bundle paths

## Sprint 50: Release Witness and Provenance Pack

- Primary artifacts:
  - repo-owned `release:witness` command
  - deterministic `release-witness.json` manifest plus copied local evidence folder
  - release docs and maintainer routing updates that make witness generation the normal provenance handoff
- Validation anchor:
  - the command should reject output directories inside the publish directory, clear stale managed outputs on rerun, and compare optional external release state without live network access
- Out of scope:
  - live GitHub API calls
  - copying secrets, environment dumps, or generic filesystem state into the witness pack

## Sprint 51: Recovery and Durability Drill

- Primary artifacts:
  - one repo-owned drill that chains backup, import, integrity audit, compatibility validation, and explicit repair boundaries
  - drill artifacts that classify recoverable, blocked, and manual-intervention cases
  - continuity docs that explain which recovery steps are deterministic and which are intentionally report-only
- Validation anchor:
  - one maintainer should be able to run the documented drill end to end and explain the outcome from repo-owned artifacts alone
- Out of scope:
  - new silent auto-heal behavior
  - widening runtime authority to "make the drill pass"

## Sprint 52: Community Contributor Starter Kit

- Primary artifacts:
  - one first-contribution lane for public fixture authoring, maintainer validation reruns, and safe issue handoff
  - contributor docs that point at the owning scripts, evidence paths, and stop-and-ask guardrails
  - roadmap and continuity updates that close the current post-polish lane cleanly
- Validation anchor:
  - a fresh contributor should be able to add or refresh one public-safe artifact using repo docs alone
- Out of scope:
  - maintainer-only credentialed release work
  - contributor workflows that depend on private chat history

## Historical Continuation Reference

### Sprint 53: Evidence Freshness Guard

- Primary artifacts:
  - one repo-owned drift checker for maintainer docs and expected artifact paths
  - failure output that names the stale doc or missing artifact contract directly
- Validation anchor:
  - a maintainer artifact rename should fail the drift check until the owning docs are updated
- Out of scope:
  - generic doc-site generation
  - network-backed artifact discovery

### Sprint 54: Recovery Incident Fixture Pack

- Primary artifacts:
  - sanitized recovery-state fixtures for recoverable, blocked, and manual-intervention cases
  - replay notes that point back to the recovery drill and integrity-audit docs
- Validation anchor:
  - a maintainer should be able to reproduce one tricky recovery-state report from repo-owned fixtures alone
- Out of scope:
  - private user workspace snapshots
  - new repair actions

### Sprint 55: Contributor Validation Sandbox

- Primary artifacts:
  - one smallest-useful contributor validation lane for fixtures, evidence refreshes, and docs
  - explicit contributor-safe versus maintainer-only command boundaries
- Validation anchor:
  - a first-time contributor should be able to prove one bounded public-safe change without entering release tooling
- Out of scope:
  - signing, notarization, or publish-state workflows
  - hidden maintainer rituals

### Sprint 56: Durability Stewardship Guide

- Primary artifacts:
  - backup rotation and restore-verification guidance grounded in repo-owned recovery evidence
  - retention notes for portable bundles and issue-safe recovery artifacts
- Validation anchor:
  - maintainers should be able to answer long-lived-workspace durability questions from repo docs and generated evidence
- Out of scope:
  - cloud backup features
  - speculative sync architecture

### Sprint 59: Public Review Dossier Pack

- Primary artifacts:
  - one repo-owned public-safe dossier command or pack format for multi-surface reviewer handoff
  - explicit copied-versus-missing evidence reporting across issue-kit, recovery, release, compatibility, and performance inputs
- Required composed inputs:
  - validation receipt
  - fixture or issue-kit context
  - compatibility and performance evidence
  - recovery or release evidence when the reviewed change touches those surfaces
- Validation anchor:
  - one cross-surface bug or change should be handoff-ready without private workspace content or ad hoc copying
- Out of scope:
  - private data packaging
  - new runtime authority

## Completed Additional-Scope Map

Sprint 59 is complete. Sprint 60 is complete. Sprint 61 is complete. Sprint 62 is complete. Sprint 63 is complete. Sprint 64 is complete. Sprint 65 is complete. Sprint 66 is complete as the print-ready PDF slice. Sprint 67 is complete as the closeout-status and drift-guard slice. The ordered additional-scope lane is complete.

## Standalone Post-Closeout Follow-On

### Sprint 68: Temp Artifact Hygiene

- Primary artifacts:
  - repo-owned `maintainer:temp-hygiene` command and focused tests
  - `verify-local.sh` auto-cleanup for auto-created `900project-verify-*` targets
  - maintainer docs that route disk-pressure and stale-temp troubleshooting through one bounded command
- Validation anchor:
  - maintainers should be able to prove whether repo-prefixed temp artifacts are the disk-pressure source from one JSON report, then clean only those artifacts without touching generic caches or the working tree
- Out of scope:
  - generic machine-cache cleanup
  - reopening the ordered continuation lane or product scope

### Sprint 69: Repo Artifact Hygiene

- Primary artifacts:
  - repo-owned `maintainer:artifact-hygiene` command and focused tests
  - ignore policy for generated `release-downloads/`, `release-publish/`, `release-witness/`, and repo-root `.tmp-release-witness-*` paths
  - maintainer docs that route repo-local generated evidence cleanup through one bounded command
- Validation anchor:
  - maintainers should be able to prove which generated repo-local artifact families are present from one JSON report, then clean only those families without touching tracked content, source files, or workspace-state directories
- Out of scope:
  - generic source-tree deletion
  - workspace-data cleanup
  - reopening the ordered continuation lane or product scope

### Sprint 70: Iframe Warning Cleanup

- Primary artifacts:
  - explicit closing tags for the attachment-preview and import-conflict preview `iframe` surfaces in `src/App.svelte`
  - a standalone sprint note and current-status docs that move the latest follow-on marker to Sprint 70
  - validation notes that prove the old five-warning iframe baseline is gone from `svelte-check`, Vite build, and the baseline verifier
- Validation anchor:
  - maintainers should be able to run the normal frontend validation path without carrying the old self-closing iframe warning noise as a known baseline
- Out of scope:
  - new preview features
  - markup-wide stylistic cleanup outside the five warning-producing `iframe` tags
  - reopening the ordered continuation lane or product scope

### Sprint 71: Duplicate Copy Hygiene

- Primary artifacts:
  - repo-owned duplicate-copy hygiene command and focused tests for suspicious untracked `* 2.*` and `* 3.*` shadows of tracked repo files
  - verifier and local-validation guidance that fail early when duplicate-copy shadows remain in the working tree
  - a standalone sprint note and current-status docs that move the latest follow-on marker to Sprint 71
- Validation anchor:
  - maintainers should be able to prove from one repo-owned command whether suspicious duplicate-copy shadows are present, whether they are identical or divergent, and whether cleanup stayed within the tracked-canonical boundary
- Out of scope:
  - generic source-tree cleanup beyond the reviewed duplicate-copy patterns
  - automatic deletion of divergent copies without an explicit maintainer opt-in
  - reopening the ordered continuation lane or product scope

### Sprint 72: Public Release Foundations

- Primary artifacts:
  - Apache-2.0 `LICENSE` and `NOTICE`
  - root governance, support, security, and code-of-conduct metadata
  - package and Cargo public repository metadata
  - release workflow references to `scripts/release/release-publish-assets.js`
  - release boundary regression coverage for workflow `node scripts/...` paths
  - public-ready README, contributing, release, local-validation, and maintainer handoff docs
- Validation anchor:
  - maintainers should be able to run one release boundary test path and prove the workflow no longer references missing release scripts
- Out of scope:
  - changing product runtime behavior
  - operating release credentials, signing, notarization, updater publication, or draft-release edits
  - reopening the ordered continuation lane or product scope

## Sprint 60: Post-Polish Lane Reset And Additional-Scope Planning

- Primary artifacts:
  - refreshed roadmap status markers and maintainer continuity docs
  - centralized active-sprint continuity tokens in the evidence-freshness guard
  - a committed Sprint 61 through Sprint 66 lane in the additional-scope plan
- Validation anchor:
  - the evidence-freshness guard should fail if docs drift back to Sprint 59 as the active slice or lose the ordered continuation after Sprint 60
- Out of scope:
  - new runtime product behavior
  - ad hoc future-scope notes that are not tied back to the ordered lane

## Sprint 61: Maintainer-Surface Frontend Regression Coverage

- Primary artifacts:
  - dedicated frontend tests for support-bundle output-path validation and suggestion behavior
  - import-review handoff output-path derivation coverage
  - workspace-integrity audit display and repair helper coverage plus minimal helper extraction needed to keep those flows testable
  - validation docs that name the focused coverage instead of relying only on broad shell smoke
- Validation anchor:
  - maintainer-facing transfer and integrity surfaces should have targeted regression coverage, not only general `svelte-check` and build coverage
- Out of scope:
  - full browser automation for every maintainer route
  - backend authority changes or new in-app issue-kit or review-dossier surfaces

## Sprint 62: macOS Release Variant Expansion

- Primary artifacts:
  - explicit `macos-intel` release variant contract on `macos-13`
  - updated publish verification, `latest.json`, and witness packaging for the new variant
  - release docs and evidence paths that make the Intel and Apple Silicon macOS lanes auditable
- Validation anchor:
  - maintainers should be able to prove which macOS variant was staged, verified, and published from repo-owned artifacts alone, including both maintained Darwin updater targets
- Out of scope:
  - unverified ad hoc artifact renaming
  - secret-bearing local signing shortcuts

## Sprint 63: Work Calendars And Capacity Profiles

- Primary artifacts:
  - portable work-calendar and capacity-profile schema
  - updated reporting and calendar projections
  - export/import and docs coverage for the new time-model contract
- Validation anchor:
  - report artifacts should make working-day assumptions explicit and reproducible from local data
- Out of scope:
  - cloud scheduling dependencies
  - hidden locale- or machine-specific calendar rules
- Carry-forward output for Sprint 64:
  - one report snapshot and bundle payload that already expose schedule assumptions as first-class portable data, so expense and variance work can extend the same artifacts instead of forking them

## Sprint 64: Budget Actuals And Expense Tracking

- Primary artifacts:
  - local expense-entry contract
  - budget actuals and variance reporting
  - CSV/PDF/export/import coverage for actual-versus-plan evidence
- Validation anchor:
  - budget math should stay integer-exact and portable across backup, bundle, and reporting paths
- Out of scope:
  - accounting integrations
  - floating-point budget math
- Carry-forward output for Sprint 65:
  - one stable actual-versus-plan report and export payload that pointer and dependency UX improvements can render without reopening budget data rules

## Sprint 65: Pointer Drag/Drop And Dependency Visuals

- Primary artifacts:
  - optional pointer drag/drop for Kanban
  - clearer dependency rendering and interaction cues in Gantt
  - accessibility notes that preserve keyboard-first fallback
- Validation anchor:
  - pointer ergonomics should reuse the same deterministic ordering and dependency contracts already enforced by the backend
- Out of scope:
  - pointer-only workflows
  - second-path task mutation APIs
- Extra guardrail:
  - when filters hide project tasks, treat pointer drag as unavailable instead of recomputing persisted board order from a partial visible subset
- Carry-forward output for Sprint 66:
  - stable board and timeline presentation semantics that the print-ready PDF system can mirror without inventing another layout-only task model

## Sprint 66: Print-Ready PDF Layout System

- Primary artifacts:
  - richer Rust PDF layout engine and print theme tokens
  - multi-surface document pack expectations
  - sample output and docs for the expanded offline PDF contract
- Validation anchor:
  - PDF output should become more presentation-ready without introducing WebView printing or platform-specific rendering drift
- Out of scope:
  - browser printing
  - network-required export

## Sprint 67: Final Closeout

- Primary artifacts:
  - completed-lane wording across `README.md`, the roadmap set, maintainer continuity docs, and local validation notes
  - one final closeout sprint note tied to the merged Sprint 66 state
  - updated evidence-freshness tokens and focused test coverage for the no-active-continuation contract
- Validation anchor:
  - the repo should stop advertising any post-polish sprint as active once Sprint 66 is merged, and the guard should fail if those status surfaces drift back
- Out of scope:
  - product runtime changes
  - reopening the additional-scope lane after it has already been closed
