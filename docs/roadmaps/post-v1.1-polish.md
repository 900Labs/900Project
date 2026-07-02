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
