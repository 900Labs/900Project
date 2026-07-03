# Post-v1.1 Execution Plan

This plan turns the remaining post-v1.1 polish lane into a maintainer-operable sequence instead of a loose backlog. It complements the sprint roadmap in `post-v1.1-polish.md` by defining execution waves, handoff gates, and the evidence each sprint should leave behind. For execution-ready deliverables by sprint, see the [Post-v1.1 implementation map](post-v1.1-implementation-map.md).

## Objectives

- Preserve the current offline-first, local-first product boundary while improving operability, review ergonomics, and contributor takeover.
- Keep each sprint small enough to validate and hand off in public without hidden maintainer context.
- Require docs, learnings, and reproducible checks every sprint so the repo stays self-explanatory.

## Current Lane

- Completed baseline: Sprint 36 through Sprint 40 retired the first notarized-release, release-recovery, attachment-preview diagnostics, import-review accessibility gaps, and public transfer-fixture groundwork.
- Current entry point: Sprint 41 is the active release-evidence-ledger and rollback-drill slice.
- Remaining lane after Sprint 41 starts: Sprint 41 through Sprint 48.

## Immediate Sprint Plan

- Sprint 41 turns the release and recovery path into explicit evidence with:
  - a repo-owned `release-evidence-ledger.json` written from the verified publish directory
  - a rollback drill doc that points at the exact staged and published artifacts maintainers should inspect
  - explicit mapping between staged manifests, flattened publish assets, and upload steps
- Sprint 42 through Sprint 43 should build on Sprint 41's evidence contract:
  - scale/performance gates should record their thresholds with the same evidence-first posture
  - the maintainer handoff pack should link to the release ledger and rollback drill instead of private release memory
- Deferred from Sprint 41 on purpose:
  - new signing models
  - new release distribution channels
  - opaque external release notes or operator logs that are not reproducible from repo-owned artifacts

## Execution Waves

### Wave 1: Review Ergonomics and Public Reproduction

- Sprint 38: attachment preview depth and fallback diagnostics.
- Sprint 39: import review accessibility and keyboard flow.
- Sprint 40: import and transfer fixture library.
- Exit condition:
  - attachment and import-review behavior is easier to reason about locally,
  - fixture-backed reproduction exists for public contributors,
  - no new backend merge state or remote dependency has been introduced.

### Wave 2: Release and Performance Evidence

- Sprint 41: release evidence ledger and rollback drill.
- Sprint 42: scale and performance gates.
- Sprint 43: open-source maintainer handoff pack.
- Exit condition:
  - release and performance claims are evidence-backed,
  - maintainers can find rollback and validation paths in repo docs,
  - the repo contains a public handoff pack that does not depend on chat history.

### Wave 3: Supportability, Integrity, and Compatibility

- Sprint 44: safe support bundle and diagnostics.
- Sprint 45: workspace integrity audit and repair drill.
- Sprint 46: schema evolution and compatibility matrix.
- Exit condition:
  - maintainers can collect safe diagnostics without leaking workspace content by default,
  - workspace health and repairability are explicit,
  - compatibility expectations are fixture-backed and documented.

### Wave 4: Boundary Regression and Maintainer Rotation

- Sprint 47: capability and secret-boundary regression pack.
- Sprint 48: maintainer rotation drill and ops kit.
- Exit condition:
  - the repo can prove its local security and release boundaries repeatedly,
  - a fresh maintainer can triage, validate, release, and recover using repo-owned materials alone.

## Sprint Definition of Done

Every remaining post-v1.1 sprint should close only when all of the following are true:

- Code scope stays inside the documented sprint boundary and does not reopen core architecture decisions.
- Relevant docs are updated in the same branch:
  - the sprint note under `docs/sprints/`
  - any affected architecture/process docs
  - `LEARNINGS.md`
- Validation evidence is recorded with exact commands and any known environment exceptions.
- A reviewer can understand the change from repo docs alone without private chat context.
- Post-merge `main` status is confirmed healthy, or a GitHub-state exception is documented with evidence before the next sprint starts.

## Branch and Handoff Rules

- Use one sprint branch per slice: `codex/sprint-<n>-<slug>`.
- Read `LEARNINGS.md` before opening the branch and update it before closing the sprint.
- Prefer the healthy working clone when the desktop checkout is dataless or otherwise unreliable.
- If GitHub Actions metadata stalls after PR checks are green, record the stale run evidence explicitly before treating it as an external-state exception.
- Reviewer handoff should always include:
  - sprint goal,
  - files changed,
  - validation commands,
  - any open environment caveats,
  - the exact next sprint boundary.

## Sprint-to-Artifact Map

- Sprint 38 should leave behind clearer preview boundary docs plus focused preview classification tests.
- Sprint 39 should leave behind keyboard traversal notes and focused accessibility regression coverage.
- Sprint 40 should leave behind sanitized fixtures plus a maintainer smoke script entrypoint.
- Sprint 41 should leave behind a structured release evidence ledger, rollback drill doc, and evidence pointers linked to verified publish assets.
- Sprint 42 should leave behind repeatable scale fixtures, thresholds, and validation commands.
- Sprint 43 should leave behind a consolidated maintainer handoff pack linked from `README.md`.
- Sprint 44 should leave behind a documented redacted support-bundle contract and sample output.
- Sprint 45 should leave behind integrity audit commands, report semantics, and repair decision rules.
- Sprint 46 should leave behind compatibility fixtures, version policy docs, and regression coverage.
- Sprint 47 should leave behind repeatable boundary checks in CI or local maintainer scripts.
- Sprint 48 should leave behind a maintainer rotation drill and an operations kit that points future work back to a documented baseline.
