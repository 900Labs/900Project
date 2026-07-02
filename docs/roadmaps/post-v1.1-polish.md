# Post-v1.1 Polish Roadmap

The v1.1 product scope is already broad. Additional scope should now tighten review ergonomics, maintainer operability, and release readiness without reopening architectural decisions that the current product deliberately keeps bounded.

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
