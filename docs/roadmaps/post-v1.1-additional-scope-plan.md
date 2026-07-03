# Post-v1.1 Additional Scope Plan

This plan turns the remaining extension lane after Sprint 43 into an execution-ready continuation track for community maintainers. The roadmap already names the scopes. This file focuses on dependencies, boundaries, and what each slice must leave behind so the work remains operable in public.

## Current Continuation Status

- Sprint 48 is complete.
- Sprint 49 is the active continuation slice.
- Remaining active lane: Sprint 49, followed by candidate Sprints 50 through 52.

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

Once Sprint 49 lands, the likely next additional-scope lane should stay narrow and evidence-first:

- Candidate Sprint 50: release witness and provenance pack
  - collect signed-release witness artifacts and verified publish deltas without widening the app shell
- Candidate Sprint 51: recovery and durability drill
  - exercise backup, import, integrity audit, compatibility validation, and repair boundaries as one maintainer flow
- Candidate Sprint 52: community contributor starter kit
  - package fixture-authoring and validation rules into a contributor takeover lane

These candidates are intentionally downstream of Sprint 49. They should start only after the current issue-kit lane proves that the repo-owned operations baseline and public-safe evidence path compose cleanly.

### Candidate Sprint 50: Release Witness And Provenance Pack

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

### Candidate Sprint 51: Recovery And Durability Drill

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

### Candidate Sprint 52: Community Contributor Starter Kit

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
