# Post-v1.1 Execution Plan

This plan turns the remaining post-v1.1 polish lane into a maintainer-operable sequence instead of a loose backlog. It complements the sprint roadmap in `post-v1.1-polish.md` by defining execution waves, handoff gates, and the evidence each sprint should leave behind. For execution-ready deliverables by sprint, see the [Post-v1.1 implementation map](post-v1.1-implementation-map.md).

## Objectives

- Preserve the current offline-first, local-first product boundary while improving operability, review ergonomics, and contributor takeover.
- Keep each sprint small enough to validate and hand off in public without hidden maintainer context.
- Require docs, learnings, and reproducible checks every sprint so the repo stays self-explanatory.

## Current Lane

- Completed baseline: Sprint 36 through Sprint 42 retired the first notarized-release, release-recovery, attachment-preview diagnostics, import-review accessibility gaps, public transfer-fixture groundwork, release-evidence-ledger groundwork, and scale/performance evidence groundwork.
- Sprint 43 then consolidated those architecture, validation, release, rollback, and issue-triage entrypoints into the maintainer handoff pack.
- Sprint 44 then added the public-safe support bundle and diagnostics contract on top of that maintainer baseline.
- Current entry point: Sprint 47 is the active capability-and-secret-boundary-regression slice.
- Remaining lane after Sprint 47 starts: Sprint 47 through Sprint 48.

## Immediate Sprint Plan

- Sprint 41 remains the release and recovery evidence input with:
  - a repo-owned `release-evidence-ledger.json` written from the verified publish directory
  - a rollback drill doc that points at the exact staged and published artifacts maintainers should inspect
  - explicit mapping between staged manifests, flattened publish assets, and upload steps
- Sprint 42 turned scale and performance claims into explicit evidence with:
  - repo-owned fixture refresh and gate-run commands
  - a machine-readable performance report under `artifacts/performance-gates/report.json`
  - documented thresholds and exception handling for contributor reruns
- Sprint 43 consolidated that evidence path with the broader maintainer docs surface:
  - one public handoff pack that routes to architecture, validation, release, rollback, fixture, and performance entrypoints
  - symptom-first issue-triage guidance for fresh maintainers
- Sprint 44 shipped the first public-safe support artifact on top of that baseline:
  - a backend-owned JSON support bundle with deterministic app/workspace summaries
  - repo-evidence pointers into the release ledger, transfer fixtures, and performance report
  - explicit redaction and diagnostics rules that stay safe for public issue filing
- Sprint 45 made workspace-health review explicit:
  - added a read-only integrity audit entrypoint and shell surface
  - classified blocking versus repairable findings
  - kept repair narrow to deterministic orphan-blob cleanup instead of drifting into silent auto-heal
- Sprint 46 should now formalize compatibility policy:
  - add a repo-owned compatibility matrix command and report
  - validate supported workspace schema versions and `.900proj` schema versions with real generated fixtures
  - make unsupported legacy migration cases fail explicitly instead of disappearing inside destructive schema changes
- Deferred from Sprint 46 on purpose:
  - downgrade export support for older app builds
  - speculative sync/mobile protocol work
  - generic archive or filesystem browsing powers
  - automatic salvage for unsupported local-only legacy rows

## Additional Scope Continuation

After Sprint 43 closes the core polish lane, the remaining additional scopes should run as one explicit continuation track rather than a loose wishlist:

- Sprint 44 through Sprint 45: supportability and workspace-health tooling
  - ship a redacted support-bundle contract first
  - then add a read-only integrity audit plus narrowly scoped repair drill semantics
- Sprint 46 through Sprint 47: compatibility and boundary regression
  - fixture-backed version-compatibility checks should land before boundary-regression automation so the repo can distinguish historical-load regressions from trust-boundary regressions
  - capability and secret-boundary checks should validate the maintenance tooling added in Sprint 44 through Sprint 46, not just the original app shell
- Sprint 48: maintainer rotation drill and ops kit
  - this should consume the handoff pack, support bundle, integrity audit, compatibility fixtures, and boundary checks as inputs
  - do not treat Sprint 48 as a doc-only recap; it should prove a fresh maintainer can operate the repo from repo-owned materials alone

For the detailed continuation plan, see [Post-v1.1 additional scope plan](post-v1.1-additional-scope-plan.md).

After Sprint 48 closes the current lane, the next uncommitted candidate wave is issue reproduction kits, release provenance witness packs, recovery/durability drills, and a community contributor starter kit. Those candidates are documented in the additional-scope plan and should only be promoted into sprint work after the maintainer rotation drill lands cleanly.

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
