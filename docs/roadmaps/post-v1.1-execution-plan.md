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
- Sprint 53 then locked the maintainer evidence map, artifact names, and active-sprint status together.
- Current closeout state: Sprint 66 is complete as the final print-ready PDF-layout slice. Sprint 67 is complete as the final closeout-status and drift-guard slice. There is no active continuation slice. Remaining ordered continuation after Sprint 67: none.
- Standalone post-closeout follow-ons: Sprint 68 adds repo-owned temp-artifact hygiene plus verifier auto-cleanup, Sprint 69 adds repo-local generated artifact hygiene plus release/evidence ignore-boundary cleanup, Sprint 70 removes the remaining self-closing iframe warnings from the verifier baseline, Sprint 71 adds duplicate-copy hygiene for suspicious untracked shadows of tracked repo files, and Sprint 72 adds public-release foundation metadata plus release workflow script-path validation, while leaving the ordered lane closed.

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
- Sprint 46 formalized compatibility policy with:
  - a repo-owned compatibility matrix command and report
  - supported workspace schema and `.900proj` schema validation through generated fixtures
  - one explicit unsupported legacy migration case instead of silent destructive fallback
- Sprint 47 then locked the maintainer trust boundary with:
  - repo-owned capability and secret-boundary regression checks
  - one machine-readable boundary report tied to docs and release notes
- Sprint 48 turned continuity into a maintained surface with:
  - a repo-owned maintainer rotation drill command
  - one symptom-first ops kit and handoff route that does not depend on chat history
- Sprint 49 now packages issue-ready public-safe evidence with:
  - one repo-owned command that takes a support bundle path plus output directory
  - a machine-readable issue kit, a human-readable issue summary, and copied public-safe repo evidence when present
  - explicit missing-evidence and mismatch reporting instead of silent omissions
- Sprint 50 now packages release provenance with:
  - one repo-owned witness command rooted in `release-evidence-ledger.json`
  - copied local release evidence plus derived publish-manifest, updater, and boundary facts
  - optional supplied GitHub release snapshot comparison without live network requirements
- Sprint 51 now proves recovery-path composition with:
  - one repo-owned drill that chains backup, import, integrity audit, compatibility validation, and explicit repair boundaries
  - explicit drill artifacts that classify recoverable versus blocked cases
- Sprint 52 closes the committed closeout lane with:
  - one contributor starter path for public fixtures, validation entrypoints, and maintainer-safe handoff rules
  - explicit stop-and-ask guardrails for contributors before local authority widens
- Sprint 53 now starts the continuation wave with:
  - one repo-owned checker for maintainer docs, artifact names, and active-sprint status
  - explicit reuse of script-owned issue-kit and release-witness filenames instead of a second doc-only copy
- Sprint 54 completed that wave with:
  - one repo-owned replay-pack command that derives public-safe recoverable, blocked, and manual-intervention incidents from the maintained recovery drill output
- Sprint 55 now continues that wave with:
  - one repo-owned contributor validation sandbox that maps public-safe proof commands onto exact evidence paths and maintainer-only stop boundaries
  - explicit provenance notes for synthetic damage cases so contributors know which evidence is generated and which evidence is copied from the drill
- Sprint 56 through Sprint 59 then closed the prior continuation wave with:
  - long-lived-workspace stewardship guidance
  - machine-readable validation receipts and fixture provenance ownership
  - one public-safe review dossier for cross-surface maintainer handoff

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
  - do not treat Sprint 48 as a doc-only recap; it should prove a fresh maintainer can operate the repo from repo-owned materials alone, including one repo-owned drill command
- Sprint 49: issue reproduction kits
  - this should consume the support-bundle contract plus the repo-owned evidence set from transfer fixtures, performance gates, release evidence, and compatibility reports
  - keep the output public-safe and evidence-first instead of turning the maintainer lane into a generic file-packaging flow
- Sprint 50 through Sprint 52: release provenance, recovery composition, and contributor takeover
  - keep these slices downstream of the issue-kit lane and reuse the existing maintainer evidence surface
  - do not widen runtime authority or reintroduce chat-history dependence just to make the follow-on tooling feel more convenient

For the detailed continuation plan, see [Post-v1.1 additional scope plan](post-v1.1-additional-scope-plan.md).

## Completed Post-Polish Additional Scope Lane

Sprint 59 is complete. The evidence-first continuation wave from Sprint 53 through Sprint 59 is now complete. Sprint 60 through Sprint 66 are complete as the committed additional-scope lane, and Sprint 67 is complete as the final closeout-status and drift-guard slice. This ordered lane is complete and no active continuation slice remains.

- Sprint 66 delivered one shared Rust print-layout engine for report-only and full project PDF export.
- Sprint 66 derived printed list, board, and timeline pages from the existing persisted project/task/dependency/milestone contracts instead of inventing a print-only payload.
- Sprint 67 closed roadmap continuity, maintainer docs, and validation notes with no remaining ordered continuation after Sprint 67.

The committed additional-scope lane now runs as:

- Sprint 60: post-polish lane reset and additional-scope planning
- Sprint 61: maintainer-surface frontend regression coverage
- Sprint 62: macOS release variant expansion
- Sprint 63: work calendars and capacity profiles
- Sprint 64: budget actuals and expense tracking
- Sprint 65: pointer drag/drop and dependency visuals
- Sprint 66: print-ready PDF layout system
- Sprint 67: final closeout

After Sprint 67 closed the status surface, this ordered lane is complete.

## Standalone Follow-On After Closeout

Sprint 68 through Sprint 72 are narrow maintainer-operability and public-readiness follow-ons rather than a reopened continuation lane.

- add one repo-owned temp-artifact hygiene command for `900project-*` temp roots
- teach `./scripts/verify-local.sh` to auto-clean only the target dir it created itself
- update maintainer routing docs so disk pressure and stale verifier targets have one bounded repo-owned response
- add one repo-owned artifact-hygiene command for generated repo-local evidence and release directories
- keep generated release and witness directories ignored and removable without touching tracked content or workspace-state folders
- replace the remaining self-closing iframe preview markup so baseline validation stops carrying the old Svelte warning noise
- add one repo-owned duplicate-copy hygiene command so stale untracked `* 2.*` and `* 3.*` file shadows cannot silently pollute validation or reviewer handoff
- add public-release foundation metadata and release workflow script-path validation for v0.1.0 repository readiness

The carry-forward dependency plan that governed the now-complete lane was:

- Sprint 66 should consume the stabilized schedule, budget-actual, timeline, and report payloads from Sprint 63 through Sprint 65 and turn them into the final print-ready offline PDF system.
- Sprint 67 should retire the active-slice wording, move the status note to a final closeout note, and leave no active continuation marker behind.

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

### Wave 5: Issue-Ready Handoff

- Sprint 49: issue reproduction kits.
- Exit condition:
  - a maintainer can turn one support bundle plus repo-owned safe evidence into one public-safe issue handoff folder,
  - missing evidence is explicit instead of implicit.

### Wave 6: Release Provenance, Recovery Composition, and Contributor Takeover

- Sprint 50: release witness and provenance pack.
- Sprint 51: recovery and durability drill.
- Sprint 52: community contributor starter kit.
- Exit condition:
  - release provenance can be packaged into one auditable witness folder,
  - maintainer recovery routes compose cleanly across backup, import, integrity, compatibility, and repair boundaries,
  - a fresh contributor can add or validate one public-safe maintainer artifact without private chat history.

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
- Sprint 49 should leave behind one repo-owned issue handoff command, issue-template guidance, and explicit public-safe evidence packaging rules.
- Sprint 50 should leave behind one repo-owned release witness command, a deterministic witness manifest, and maintainer docs that distinguish local copied evidence from optional external release state.
- Sprint 51 should leave behind one recovery-and-durability drill plus explicit recoverable-versus-blocked artifact output.
- Sprint 52 should leave behind one contributor starter lane with first-contribution rules tied to repo-owned scripts, fixtures, and handoff artifacts.
- Sprint 53 should leave behind one maintainer evidence checker that locks README, roadmap, handoff, validation, issue-kit, release-witness, and recovery-drill references to the repo-owned command surface.
