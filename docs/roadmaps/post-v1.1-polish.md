# Post-v1.1 Polish Roadmap

The v1.1 product scope is already broad. Additional scope should now tighten review ergonomics, maintainer operability, and release readiness without reopening architectural decisions that the current product deliberately keeps bounded.

For execution order, sprint gates, and maintainer handoff rules, see [Post-v1.1 execution plan](post-v1.1-execution-plan.md). For execution-ready deliverables by sprint, see the [Post-v1.1 implementation map](post-v1.1-implementation-map.md).

Current status: Sprint 66 is complete as the final print-ready PDF-layout slice. Sprint 67 is complete as the final closeout-status and drift-guard slice. There is no active continuation slice. Remaining ordered continuation after Sprint 67: none.

Standalone follow-on after closeout: Sprint 68 adds repo-owned temp-artifact hygiene and `verify-local.sh` auto-cleanup for repo-prefixed temp targets, Sprint 69 adds repo-local generated artifact hygiene plus release/evidence ignore-boundary cleanup, Sprint 70 removes the last self-closing iframe warnings from the verifier baseline, Sprint 71 adds duplicate-copy hygiene for suspicious untracked shadows of tracked repo files, and Sprint 72 adds public-release foundation metadata plus release workflow script-path validation, without reopening the ordered continuation lane.

## Guardrails

- Keep the product offline-first and local-first. New polish work should not introduce network-required runtime behavior.
- Keep import review derived from explicit per-conflict selections. Do not introduce hidden backend review sessions, partial-write merge modes, or a second retry payload shape.
- Keep attachment merge bounded. Prefer better review ergonomics or explicit post-import repair flows over arbitrary per-field mixing across entities.
- Keep security-sensitive filesystem and release actions backend-owned or workflow-owned. The shell should not gain generic file-path capabilities just to add convenience.
- Leave behind reproducible docs, sprint notes, and `LEARNINGS.md` updates so community maintainers can continue without chat history.

## Additional Scope Plan

### Sprint 33: Import Selection Audit Summary

- Add strategy summary chips for the pending retry payload.
- Add per-conflict selected-action badges so selected-only review is scannable at a glance.
- Derive the summary from the same `importResolutionSelections` map and backend retry payload builder already in use.

### Sprint 34: Import Review Focus Filters

- Add maintainer-facing filters for entity type and attachment-specific conflict capabilities on top of the existing reason-group queue.
- Keep filtering frontend-derived from the reviewed conflict payload. No backend review cursor or persisted user review state should be added.
- Target use case: large conflict sets where a maintainer needs to isolate attachment conflicts, task conflicts, or one review surface at a time before retrying.

### Sprint 35: Import Review Handoff Export

- Add a copy/export path for the reviewed resolution set and strategy summary.
- Export the same explicit per-conflict selections and reviewed conflict fingerprint metadata already required by the backend.
- Target use case: maintainer audit trails, reviewer handoff, or support/debugging without screenshots.

### Sprint 36: Maintainer-Verified Notarized macOS Release

- Execute the first successful notarized macOS release run on top of the existing release verification layer.
- Capture the exact operator checklist, evidence locations, and failure-recovery notes in repo docs.
- Keep the output focused on reproducibility, not tribal knowledge about one maintainer machine.

### Sprint 37: Release Rehearsal and Recovery Hardening

- Add release rehearsal improvements around signed updater publication, variant verification, and operator recovery when one staged artifact is invalid.
- Tighten documentation and scripting around partial reruns so maintainers can recover without re-learning the entire release flow.
- Keep the release contract deterministic and file-manifest-based.

### Sprint 38: Attachment Preview Depth and Fallback Diagnostics

- Expand safe preview diagnostics for supported text-like formats and make unsupported preview reasons clearer.
- Keep preview bounded and backend-owned. This is not a binary diff sprint and does not widen attachment merge strategy rules.
- Target use case: reduce ambiguity when a conflict has a file attached but inline preview is intentionally unavailable.

## Sequencing Rationale

- Sprint 33 through Sprint 35 stay inside the current import-review contract and improve maintainer throughput without risking merge-model drift.
- Sprint 36 and Sprint 37 retire release-operability risk that is already called out in the repo README as a near-term milestone.
- Sprint 38 returns to attachment polish only after the review and release paths are easier to operate.

## Additional Scope Extension

These follow-on sprints extend the same philosophy after Sprint 38: tighten maintainer throughput, keep evidence reproducible, and improve open-source takeover without reopening the core offline-first architecture.

### Sprint 39: Import Review Accessibility and Keyboard Flow

- Add keyboard-first navigation, clearer focus order, and screen-reader-safe labels across the import review queue, filters, grouped actions, and conflict detail surfaces.
- Keep the work shell-local and derived from the same explicit resolution map. Do not add backend review sessions or alternate merge payloads.
- Target use case: maintainers reviewing large conflict sets quickly without relying on pointer-only flows.

### Sprint 40: Import and Transfer Fixture Library

- Add sanitized sample workspaces, bundle-conflict fixtures, and maintainer smoke scripts that cover import review, attachment inspection, export/import round-trips, and repair flows.
- Keep fixtures deterministic, repo-owned, and safe for open-source distribution. Do not rely on private machine state or ad hoc local archives.
- Target use case: contributors can reproduce merge and transfer bugs without rebuilding tribal context from chat history.

### Sprint 41: Release Evidence Ledger and Rollback Drill

- Capture structured release evidence for notarized macOS, updater manifests, staged artifact verification, and GitHub draft publication in repo-owned docs and machine-readable logs.
- Add a documented rollback and partial-rerun drill so a maintainer can recover from one bad artifact or one failed publish step without re-learning the full release path.
- Target use case: release ownership can be handed across maintainers with auditable evidence instead of memory.

### Sprint 42: Scale and Performance Gates

- Add repeatable performance fixtures and checks for large workspaces, large import-conflict sets, attachment preview responsiveness, and export/PDF non-freezing behavior.
- Keep the gates evidence-oriented: record baseline commands, thresholds, and exceptions in repo docs rather than leaving scale claims implicit.
- Target use case: preserve the product's resource-conscious desktop contract as polish work and community contributions continue.

### Sprint 43: Open-Source Maintainer Handoff Pack

- Consolidate architecture maps, sprint continuity notes, validation paths, release decision trees, and issue-triage guidance into one maintainer handoff pack.
- Keep the handoff public-release-safe and repo-native. The goal is a new maintainer being able to continue work without private chat history, hidden machine assumptions, or unexplained branching rituals.
- Target use case: durable community takeover after the core post-v1.1 polish lane is complete.

## Extended Sequencing Rationale

- Sprint 39 closes a usability gap on the existing import-review surface before new maintainer fixtures and release evidence are layered on top.
- Sprint 40 turns the import and transfer model into something contributors can reproduce safely in public, which reduces regression risk for Sprint 41 and Sprint 42.
- Sprint 41 and Sprint 42 convert release-readiness and scale claims into maintainable evidence instead of one-off maintainer knowledge.
- Sprint 43 finishes by packaging the current architecture, workflow, and validation discipline into an explicit community handoff set.

## Additional Scope Extension II

These additional scopes continue the same philosophy after Sprint 43: make support, recovery, compatibility, and security boundaries maintainable by the next contributor without introducing a remote-service dependency or a second architecture.

### Sprint 44: Safe Support Bundle and Diagnostics

- Add a maintainer-facing support-bundle export that captures app version, platform, verification summaries, recent repo-owned error metadata, and release/import evidence pointers without copying workspace content or attachment blobs by default.
- Keep the bundle local-first and redaction-aware. Diagnostic export is for reproducibility, not for silently widening file-system access or creating a telemetry pipeline.
- Target use case: contributors can attach a deterministic issue artifact for merge, release, or preview bugs without screen-recording the full app state.

### Sprint 45: Workspace Integrity Audit and Repair Drill

- Add a backend-owned integrity audit for dangling task references, dependency cycles, orphaned attachment blobs, timer/task mismatches, and import/replay residue that should never survive a healthy workspace.
- Keep repair explicit and scoped. Audits may propose repair actions, but no silent auto-healing should rewrite portable state behind the maintainer's back.
- Target use case: a maintainer can prove whether a reported workspace is structurally sound before debugging higher-level UI behavior.

### Sprint 46: Schema Evolution and Compatibility Matrix

- Add repo-owned compatibility fixtures and docs for workspace schema versions, `.900proj` manifest versions, and upgrade-path expectations across supported desktop releases.
- Keep compatibility rules explicit and testable. Future sync/mobile work should inherit a documented local contract instead of reverse-engineering which historical bundles still load.
- Target use case: contributors can change migrations or export/import logic with an auditable compatibility baseline instead of relying on tribal memory.

### Sprint 47: Capability and Secret-Boundary Regression Pack

- Add repeatable checks for Tauri capability scoping, updater build gating, release-secret confinement, and the absence of generic Tauri plugin escape surfaces that the product does not need.
- Keep the checks repo-owned and automation-friendly. This is a regression pack, not a one-time manual audit.
- Target use case: maintainers can prove that polish or contributor changes did not quietly widen the local attack surface.

### Sprint 48: Maintainer Rotation Drill and Ops Kit

- Add a maintainer rotation drill that exercises issue intake, fixture selection, validation entrypoints, release evidence lookup, and rollback/support decision trees using only repo docs and scripts.
- Leave behind one repo-owned command that verifies the drill surface stays intact, not just the human docs.
- Keep the kit public-release-safe and repo-native. A new maintainer should not need private chat history or one machine's shell notes to take over.
- Target use case: open-source continuity remains real after the initial handoff pack lands, not just aspirational.

## Extension II Sequencing Rationale

- Sprint 44 comes first because reproducible support artifacts reduce the cost of every later audit, repair, and compatibility investigation.
- Sprint 45 then turns workspace-health debugging into an explicit product-maintenance path before compatibility fixtures start multiplying.
- Sprint 46 formalizes version evolution once the repo can already explain and validate workspace health.
- Sprint 47 locks down capability and secret boundaries after the new support and compatibility tooling exists, so the added operability surface does not widen trust assumptions by accident.
- Sprint 48 closes the loop by proving a fresh maintainer can operate the whole lane using only repo-owned materials.

## Post-Polish Active Continuation

### Sprint 49: Issue Reproduction Kits

- Turn support bundles, transfer fixtures, release evidence, performance reports, and compatibility artifacts into one issue-ready reproduction kit path.
- Leave behind one maintainer-facing command and issue-template guidance instead of ad hoc repro recipes.
- Keep the output public-safe and grounded in the repo-owned evidence already built across Sprint 40 through Sprint 48.

### Sprint 50: Release Witness and Provenance Pack

- Package the release evidence ledger, staged manifests, publish-manifest deltas, updater provenance, and boundary-regression output into one auditable witness folder.
- Keep the pack repo-owned, machine-readable, and public-safe. No live network requests or secret-bearing environment state should be needed to explain release provenance.
- Accept optional supplied GitHub release snapshot JSON so maintainers can compare published external state without turning the command into a network client.

### Sprint 51: Recovery and Durability Drill

- Run one repo-owned drill that chains backup, import, integrity audit, compatibility validation, and explicit repair boundaries together.
- Keep the drill evidence-first and deterministic so maintainers can tell whether a workspace is recoverable, blocked, or manually irreparable without inventing new authority.
- Reuse the existing support bundle, issue-kit, integrity-audit, compatibility, and release witness surfaces instead of widening runtime power.

### Sprint 52: Community Contributor Starter Kit

- Package fixture authoring, validation entrypoints, and maintainer boundary rules into a first-contribution lane.
- Keep the output public-safe and grounded in the repo-owned evidence already built across Sprint 40 through Sprint 51.
- End the current post-polish lane with one contributor path that does not require private chat history or maintainer-specific shell rituals.

## Completed Continuation And Ordered Additional Scope Lane

These scopes stay intentionally narrower than the product-build sprints that came before them. Sprint 59 closed the prior evidence-first continuation lane, and Sprint 60 now opens the next ordered additional-scope lane without reopening the offline-first architecture.

### Recommended Start Order

- Sprint 54 landed first because Sprint 53 already stabilized the maintainer evidence map and the recovery-state fixtures needed to publish against that locked surface instead of drifting prose.
- Sprint 55 landed next so contributor-safe validation boundaries point at the real evidence map and recovery fixtures rather than an intermediate draft.
- Sprint 56 landed to lock long-lived-workspace stewardship against the finished recovery, compatibility, and contributor-validation evidence owners.
- Sprint 58 landed first so the public fixture and generated evidence surface now has one explicit ownership map before dossier composition depends on it.
- Sprint 59 landed last because dossier composition depended on the narrower receipt, provenance, issue-kit, recovery, release-witness, compatibility, and performance contracts already being stable.

### Sprint 53: Evidence Freshness Guard

- Add one repo-owned check that maintainer docs, generated artifact paths, and expected machine-readable evidence outputs still line up.
- Keep the guard drift-focused. It should catch stale docs or renamed artifacts, not become a generic site generator or release client.
- Target use case: contributors can change maintainer tooling without silently breaking the documented evidence map.

### Sprint 54: Recovery Incident Fixture Pack

- Turn Sprint 51 recovery outcomes into sanitized fixture-backed incident cases for recoverable, blocked, and manual-intervention reports.
- Keep the pack public-safe and deterministic. Use repo-owned fixtures and generated artifacts rather than private user workspaces.
- Target use case: maintainers and contributors can replay tricky recovery reports without reconstructing corruption by hand.

### Sprint 55: Contributor Validation Sandbox

- Add one contributor-safe validation lane that demonstrates the smallest useful command set for fixture changes, report refreshes, and maintainer-safe docs edits.
- Keep maintainer-only release and credentialed work clearly out of scope. This lane is for bounded public contributions only.
- Target use case: first-time contributors can prove a safe change without guessing which heavyweight maintainer flows apply.

### Sprint 56: Durability Stewardship Guide

- Add explicit backup rotation, restore-verification cadence, and exported-bundle retention guidance grounded in the repo-owned recovery drill.
- Keep the output evidence-first and local-first. This is a stewardship contract for long-lived offline workspaces, not a cloud backup feature.
- Target use case: community maintainers can give durable operational guidance for long-lived workspaces without inventing policy ad hoc.

## Sprint 67 Final Closeout And Completed Additional-Scope Lane

Sprint 67 closes the repo-owned status surface after Sprint 66 delivered the final product slice. There is no active continuation slice. Remaining ordered continuation after Sprint 67: none.

### Sprint 60: Post-Polish Lane Reset And Additional-Scope Planning

- Close the stale Sprint 59 active markers across `README.md`, the roadmap set, maintainer continuity docs, and the evidence-freshness guard.
- Centralize the active-sprint continuity tokens so future lane changes do not require hunting hard-coded sprint numbers across the drift checker.
- Commit the next ordered additional-scope lane in repo docs so future work stays explicit for community maintainers instead of slipping back into scattered follow-on notes.

### Sprint 61: Maintainer-Surface Frontend Regression Coverage

- Add dedicated frontend regression coverage for support-bundle export path validation and suggestion behavior, import-review handoff output-path derivation, and workspace-integrity audit display and repair affordances that currently rely mostly on general typecheck and build coverage.
- Keep the work shell-local and helper-driven. This is about proving the current transfer-panel UX contract, not inventing new maintainer UI for script-owned issue-kit or review-dossier flows or widening backend authority.
- Target use case: maintainer-facing transfer and integrity surfaces become testable public contracts instead of "covered indirectly" flows.

### Sprint 62: macOS Release Variant Expansion

- Add an explicit `macos-intel` release variant on `macos-13` so Intel distribution is handled deliberately rather than hidden behind the current Apple Silicon `macos-15` path.
- Update publish verification, release witness packaging, `latest.json`, and release docs so maintainers can reason about the extra macOS artifact family and both Darwin updater targets without ad hoc naming rules.
- Target use case: the release lane can support Intel and Apple Silicon macOS distribution without weakening the current verification discipline.

### Sprint 63: Work Calendars And Capacity Profiles

- Add workspace-local working-calendar, holiday, and capacity-profile rules so reporting, calendar, and utilization views can move past the current fixed weekday and 28-day assumptions.
- Keep the model local-first and exportable. Future sync should inherit an explicit portable calendar contract instead of a hidden desktop-only assumption.
- Target use case: offline teams can model real working time without cloud scheduling infrastructure.
- This slice is the completed entry point for the remaining lane. Sprint 64 through Sprint 66 should build on the same schedule summary and bundle-portable contract instead of reintroducing report-only assumptions.

### Sprint 64: Budget Actuals And Expense Tracking

- Extend the current planning-only budget model with local expense entries, project and category actuals, donor-linked utilization, and variance reporting.
- Keep monetary math integer-exact and portable through export/import, CSV, and PDF handoff surfaces.
- Target use case: NGOs and contractors can compare planned versus actual spend without leaving the offline workspace.
- Carry-forward rule: land actual-versus-plan outputs on the existing report snapshot, CSV sections, and bundle-transfer surfaces created by Sprint 63 rather than creating a second reporting path.
- This slice is the completed entry point for the remaining lane. Sprint 65 and Sprint 66 should build on the same portable budget-actual payload instead of reopening budget data semantics.

### Sprint 65: Pointer Drag/Drop And Dependency Visuals

- Add optional pointer drag/drop for Kanban on top of the current keyboard-first workflow and improve dependency visuals in the Gantt surface without changing the underlying task and dependency contracts.
- Keep accessible keyboard flows as the baseline. Pointer ergonomics should layer on top of the reviewed ordering and dependency model, not replace it.
- Target use case: teams get faster direct-manipulation planning while keeping the deterministic backend history model intact.
- Execution checkpoint: keep pointer drag unavailable whenever search or board filters would hide project tasks from persisted ordering decisions.
- Execution checkpoint: derive richer Gantt dependency cues from the existing dependency type, lag, and critical-path facts instead of adding a second authoring or persistence contract.
- Carry-forward rule: reuse the existing ordering, dependency, and `change_log` contracts after Sprint 64 stabilizes the remaining reporting surfaces; do not add pointer-only mutations or a second task-move API.

### Sprint 66: Print-Ready PDF Layout System

- Upgrade the current summary-oriented Rust PDF output into a more presentation-ready offline document system for task lists, boards, timelines, and reporting packs.
- Keep rendering Rust-owned and deterministic across platforms; do not backslide into WebView printing or network-dependent export.
- Target use case: the repo can meet the "print-ready workflows" product promise more completely without breaking the current offline contract.
- Carry-forward rule: consume the now-stable schedule, budget-actual, and richer Gantt/report surfaces from Sprint 63 through Sprint 65 so print-ready output closes the product lane instead of racing still-moving payloads.

### Sprint 67: Final Closeout

- Retire stale "Sprint 66 is active" wording across `README.md`, the roadmap set, maintainer continuity docs, and the evidence-freshness guard after PR `#65` merged.
- Keep the completed-lane wording centralized in `scripts/maintainers/evidence-freshness.js` so future drift checks work from one repo-owned status contract.
- Target use case: a fresh maintainer can tell from the repo alone that all committed post-polish sprints are complete and no active continuation slice remains.
- Lane closeout rule: Sprint 66 closes the product lane, and Sprint 67 closes the repo-owned status surface without reopening scope.

## Standalone Post-Closeout Maintainer Follow-On

The ordered continuation lane remains closed after Sprint 67. Small maintainer-operability follow-ons may still land when they tighten the repo-owned workflow without reopening product scope or changing the final lane status markers.

### Sprint 68: Temp Artifact Hygiene

- Add one repo-owned `npm run maintainer:temp-hygiene` command that reports and can delete only `900project-*` temp artifacts under the known temp roots.
- Update `./scripts/verify-local.sh` so auto-created `900project-verify-*` Cargo targets are removed on exit unless a maintainer explicitly sets `VERIFY_KEEP_CARGO_TARGET_DIR=1`.
- Route maintainer docs and local-validation notes through the new cleanup path so disk-pressure triage stays evidence-first and bounded instead of turning into ad hoc shell cleanup.

### Sprint 69: Repo Artifact Hygiene

- Add one repo-owned `npm run maintainer:artifact-hygiene` command that reports and can delete only known generated artifact paths inside the checkout.
- Add ignore-boundary coverage for generated `release-downloads/`, `release-publish/`, `release-witness/`, and repo-root `.tmp-release-witness-*` paths so normal repo status stays readable after release or review work.
- Route maintainer docs and local-validation notes through the new repo-local cleanup path so generated evidence cleanup stays bounded, tracked-content-safe, and separate from portable workspace-state handling.

### Sprint 70: Iframe Warning Cleanup

- Replace the remaining self-closing attachment-preview and import-conflict preview `iframe` tags in `src/App.svelte` with explicit closing tags.
- Prove that `svelte-check`, Vite production builds, and the baseline verifier no longer carry the old five-warning iframe baseline.
- Keep the sprint review- and maintainer-focused: no new preview behavior, viewer capability, or product-scope expansion.

### Sprint 71: Duplicate Copy Hygiene

- Add one repo-owned `npm run maintainer:duplicate-copy-hygiene` command that reports suspicious untracked `* 2.*` and `* 3.*` shadows of tracked repo files and classifies them as `identical` or `divergent`.
- Prove that `./scripts/verify-local.sh` now fails when stale duplicate-copy shadows remain in the working tree.
- Keep cleanup conservative: delete identical copies by default and require explicit reviewed opt-in before deleting divergent copies.

### Sprint 72: Public Release Foundations

- Add Apache-2.0 licensing, notice, governance, support, security, and code-of-conduct metadata for v0.1.0 public repository readiness.
- Update package and Cargo metadata so public consumers see the repository, homepage, license, and publication boundary.
- Fix release workflow publish steps to call `scripts/release/release-publish-assets.js` and prove workflow script paths through the release boundary regression pack.
- Keep the sprint docs-only and release-guard focused: no product runtime behavior or ordered-lane scope is reopened.

## Execution Checkpoints

These checkpoints turn the remaining polish lane into a repeatable maintainer plan instead of a loose backlog.

### Sprint 35: Import Review Handoff Export

- Export a deterministic JSON handoff artifact derived from the same reviewed conflict fingerprint and explicit per-conflict selections already used for retry.
- Provide a maintainer-facing copy path for the human-readable review summary without introducing backend review sessions or a second retry payload shape.
- Update merge architecture docs and add a sprint note that explains what is included in the handoff artifact and what is intentionally excluded.

### Sprint 36: Maintainer-Verified Notarized macOS Release

- Run one successful notarized macOS release from the repo-owned workflow and capture the exact operator sequence.
- Record the resulting evidence locations, secret expectations, and failure-recovery notes in release docs.
- Keep the deliverable focused on reproducibility across maintainer machines, not on one-off local shell history.

### Sprint 37: Release Rehearsal and Recovery Hardening

- Add partial-rerun guidance and script support for one bad staged artifact, one failed updater manifest, or one interrupted draft-release publish.
- Make the release evidence chain executable through repo scripts and verification commands rather than prose-only instructions.
- Update `LEARNINGS.md` with the recovery paths that would otherwise be rediscovered during the next release.

### Sprint 38: Attachment Preview Depth and Fallback Diagnostics

- Expand safe preview diagnostics for supported text-like formats while keeping large-file and unsupported-format behavior intentionally bounded.
- Improve maintainer-facing reasons for unavailable incoming or local preview so conflict-review ambiguity drops without widening attachment merge rules.
- Capture any preview boundary decisions in the attachments architecture docs to keep later contributors from widening the capability surface casually.

### Sprint 39: Import Review Accessibility and Keyboard Flow

- Add keyboard-first navigation and focus-order clarity across queue modes, filters, bulk actions, and conflict-detail surfaces.
- Validate the resulting behavior with focused frontend tests and manual keyboard traversal notes in the sprint write-up.
- Keep all accessibility improvements derived from the current shell state model rather than adding backend review state.

### Sprint 40: Import and Transfer Fixture Library

- Add sanitized public fixtures for bundle import conflicts, attachment inspection, transfer round-trips, and repair flows.
- Ship maintainer smoke commands that exercise those fixtures end to end without relying on private local archives or chat history.
- Document fixture provenance and refresh rules so contributors know which cases represent baseline regression coverage.

### Sprint 41: Release Evidence Ledger and Rollback Drill

- Persist structured release evidence for notarization, updater publication, asset verification, and draft-release creation in repo-owned artifacts or docs.
- Add a rollback drill that proves maintainers can recover from one bad publish step without re-running an entire release from scratch.
- Keep the evidence ledger public-release-safe and explicit about what still depends on external credentials.

### Sprint 42: Scale and Performance Gates

- Add repeatable fixture-driven checks for large workspaces, large conflict queues, attachment preview responsiveness, and non-freezing export paths.
- Record baseline commands, thresholds, and acceptable exceptions in repo docs so performance claims are reviewable.
- Keep the gates lightweight enough to be rerun by contributors on ordinary development machines.

### Sprint 43: Open-Source Maintainer Handoff Pack

- Consolidate architecture maps, sprint continuity notes, validation entrypoints, release decision trees, and issue-triage guidance into one public handoff pack.
- Make the pack self-sufficient for a new maintainer who has the repo but not the original chat history.
- Close the polish lane by updating the roadmap and README so future work clearly branches from a documented handoff baseline.

### Sprint 44: Safe Support Bundle and Diagnostics

- Export a deterministic, redacted support bundle that captures release/import/preview evidence without copying live workspace content or attachment blobs by default.
- Document exactly what the bundle includes, what it excludes, and which fields are safe to attach to a public issue.
- Keep support-bundle generation backend-owned so the shell does not gain generic path or archive authority.

### Sprint 45: Workspace Integrity Audit and Repair Drill

- Add a read-only integrity audit entrypoint first, then layer explicit repair actions only for findings that can be fixed deterministically.
- Cover task trees, dependency graphs, attachments, timers, and import residue with backend tests and a maintainer drill doc.
- Record which findings are repairable, which are report-only, and which should block export/import or release confidence.

### Sprint 46: Schema Evolution and Compatibility Matrix

- Add fixture-backed compatibility checks for historical workspace migrations and `.900proj` bundle manifests.
- Document supported upgrade paths, unsupported downgrade cases, and the contract for future manifest/schema version bumps.
- Keep compatibility evidence in repo-owned tests and docs so later contributors do not infer support policy from old release artifacts.

### Sprint 47: Capability and Secret-Boundary Regression Pack

- Add checks that prove Tauri capabilities, updater states, release-secret scoping, and filesystem boundaries remain intentionally narrow.
- Make regression output easy to review in CI or local maintainer runs instead of burying it in prose-only checklists.
- Update architecture and release docs whenever a boundary check becomes part of the maintained contract.

### Sprint 48: Maintainer Rotation Drill and Ops Kit

- Run a repo-only maintainer drill that covers issue triage, fixture selection, validation, release evidence lookup, rollback choice, and support-bundle interpretation.
- Consolidate the resulting scripts, docs, and decision trees into one operations kit that survives contributor turnover.
- End the extension by refreshing the roadmap and README so the next work lane clearly starts from a verified maintainer-ops baseline.

### Sprint 49: Issue Reproduction Kits

- Package one exported support bundle plus one public-safe allowlist of repo evidence into a machine-readable issue kit and human-readable issue summary.
- Record missing or mismatched repo evidence explicitly instead of silently skipping it.
- Update maintainer docs, issue-template guidance, and sprint status markers so the active public-safe handoff path is obvious.

### Sprint 50: Release Witness and Provenance Pack

- Generate one deterministic release witness folder from `release-evidence-ledger.json`, the current publish directory, the maintained boundary-regression command, and optional supplied GitHub release snapshot JSON.
- Keep the contract public-safe and explicit about what was copied locally, what was derived locally, what is missing, and what was not provided externally.
- Update release, maintainer, and roadmap docs so future release review routes through the witness pack instead of workflow-log archaeology.

### Sprint 51: Recovery and Durability Drill

- Prove that backup, import, integrity audit, compatibility validation, and explicit repair boundaries compose cleanly as one maintainer recovery drill.
- Leave behind drill artifacts that classify success, blocked recovery, and manual-intervention cases without widening runtime authority.
- Update the maintainer continuity docs and `LEARNINGS.md` with the exact recovery sequence that later maintainers should repeat.

### Sprint 52: Community Contributor Starter Kit

- Publish one first-contribution path for fixture authoring, validation reruns, and maintainer-safe issue handoff.
- Keep the starter kit grounded in repo-owned scripts and public-safe artifacts, not on maintainer-local setup lore.
- End the lane with a documented contributor takeover path that can survive normal open-source turnover.
