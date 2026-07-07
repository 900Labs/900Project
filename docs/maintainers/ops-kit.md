# Maintainer Ops Kit

Sprint 48 introduced this routing document, Sprint 49 added the issue reproduction kit command, Sprint 50 added the release witness pack, Sprint 51 added the recovery and durability drill, Sprint 52 added the contributor-safe starter path, Sprint 53 locked the evidence map itself, Sprint 54 packaged drill-derived recovery incidents on top of that baseline, Sprint 55 added one exact contributor validation sandbox for public-safe proof commands, Sprint 56 added one exact durability stewardship route for long-lived workspace retention and restore guidance, Sprint 57 added one exact validation-receipt route for machine-readable handoff of what was actually run, Sprint 58 added one exact provenance-ledger route for public fixture and generated evidence ownership, Sprint 59 added one exact review-dossier route for cross-surface reviewer handoff, Sprint 60 reset the ordered continuation lane, Sprint 61 added focused frontend regression coverage for the maintainer-facing transfer and integrity surfaces, Sprint 62 expanded the release contract with an explicit Intel macOS variant, Sprint 63 added a portable schedule model for work calendars and per-member capacity overrides, Sprint 64 added portable budget actuals and expense tracking, Sprint 65 layered pointer drag/drop plus richer Gantt dependency cues on top of the same deterministic task and dependency contracts, Sprint 66 turned the Rust PDF exporter into a print-ready project pack surface, Sprint 67 closed the repo-owned status surface with the final no-active-continuation contract, Sprint 68 added one standalone temp-artifact hygiene route for repo-prefixed verifier and sprint outputs, Sprint 69 added one standalone repo-artifact hygiene route for generated review, release, and evidence directories inside the checkout, Sprint 70 removed the last self-closing iframe warning noise from the attachment-preview verifier baseline, Sprint 71 added one standalone duplicate-copy hygiene route for suspicious untracked `* 2.*` and `* 3.*` shadows of tracked repo files, and Sprint 72 added public-release foundation metadata plus release workflow script-path validation. Use this kit when you need to intake an issue, choose the right fixture or validation path, inspect release evidence, classify recovery paths, answer long-lived-workspace durability questions, identify who owns a public-safe artifact path, build a validation, release-provenance, or cross-surface reviewer handoff, choose a rollback path, interpret support artifacts, publish a public-safe recovery replay pack, verify that the maintainer evidence surface is still current, audit the contributor validation lane, clean repo-prefixed temp artifacts, clean repo-local generated artifacts, clean suspicious duplicate-copy shadows, route public governance/support/security reports, or close out a merged sprint without relying on chat history.

## Start Here

1. Read [Maintainer handoff pack](handoff-pack.md).
2. Use [Issue triage guide](issue-triage.md) to classify the symptom.
3. Run the narrowest repo-owned command that matches the report.
4. Record the exact command, artifact path, and doc consulted before widening the investigation.

## Routing Matrix

| Need | First command or entrypoint | Primary docs | Evidence or artifact paths |
| --- | --- | --- | --- |
| Baseline repo contract | `./scripts/verify-local.sh` | [Local validation](../process/local-validation.md), [Sprint workflow](../process/sprint-workflow.md) | command output, failing step name, PR CI, post-merge `main` CI |
| Repo temp artifact cleanup or disk-pressure triage | `npm run maintainer:temp-hygiene` | [Temp artifact hygiene](../process/temp-artifact-hygiene.md), [Local validation](../process/local-validation.md), [Issue triage guide](issue-triage.md) | JSON report printed to stdout |
| Repo-local generated artifact cleanup or release-evidence clutter | `npm run maintainer:artifact-hygiene` | [Repo artifact hygiene](../process/repo-artifact-hygiene.md), [Local validation](../process/local-validation.md), [Issue triage guide](issue-triage.md) | JSON report printed to stdout |
| Suspicious untracked duplicate-copy shadows of tracked repo files | `npm run maintainer:duplicate-copy-hygiene` | [Duplicate copy hygiene](../process/duplicate-copy-hygiene.md), [Local validation](../process/local-validation.md), [Issue triage guide](issue-triage.md) | JSON report printed to stdout |
| Public repo license, governance, support, or security routing | `LICENSE`, `NOTICE`, `GOVERNANCE.md`, `SUPPORT.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md` | [Contribution guide](../../CONTRIBUTING.md), [Maintainer handoff pack](handoff-pack.md) | issue or PR links with no private workspace data, secrets, local absolute paths, or exploit details in public comments |
| Maintainer evidence/docs drift | `npm run maintainer:evidence:freshness` | [Maintainer evidence freshness](evidence-freshness.md), [Maintainer handoff pack](handoff-pack.md), [Local validation](../process/local-validation.md) | JSON report printed to stdout |
| Contributor-safe first-change lane drift | `npm run contributor:starter:check` | [Community contributor starter kit](../contributors/starter-kit.md), [Local validation](../process/local-validation.md) | JSON report printed to stdout |
| Contributor validation sandbox drift | `npm run contributor:validation:sandbox` | [Contributor validation sandbox](../contributors/validation-sandbox.md), [Local validation](../process/local-validation.md) | JSON report printed to stdout |
| Fixture-backed import/export regression | `npm run fixtures:transfer:smoke` | [Transfer fixtures](../process/transfer-fixtures.md), [Issue triage guide](issue-triage.md) | `artifacts/transfer-fixtures/catalog.json` |
| Scale-sensitive or export performance regression | `npm run performance:gates:run` | [Performance gates](../process/performance-gates.md), [Issue triage guide](issue-triage.md) | `artifacts/performance-gates/report.json` |
| Older workspace or bundle compatibility | `npm run compatibility:matrix:run` | [Compatibility matrix](../process/compatibility-matrix.md) | `artifacts/compatibility-matrix/report.json` |
| Capability, updater, workflow script-path, or workflow-secret drift | `npm run release:boundary` | [Release boundary regressions](../process/release-boundary-regressions.md) | JSON report printed to stdout |
| Release evidence lookup before publish or recovery | `npm run release:ledger`, `npm run release:verify:publish`, `npm run release:publish:assets` | [Release process](../process/release.md) | `release-publish/release-evidence-ledger.json`, `release-publish/release-index.json`, `release-publish/latest.json` |
| Release provenance handoff for reviewer or maintainer audit | `npm run release:witness -- --ledger-path <path> --output-dir <dir>` | [Release witness pack](../process/release-witness-pack.md), [Release process](../process/release.md) | `release-witness/release-witness.json`, `release-witness/evidence/` |
| Rollback choice after one bad artifact or interrupted publish | `npm run release:publish:assets`, `./scripts/merge-sprint-pr.sh` | [Release rollback drill](../process/release-rollback-drill.md), [Release process](../process/release.md), [Sprint workflow](../process/sprint-workflow.md) | `release-downloads/`, `release-publish/release-evidence-ledger.json` |
| Public-safe support interpretation | Export support bundle, then run integrity audit | [Support bundles](../process/support-bundles.md), [Workspace integrity audits](../process/workspace-integrity-audits.md), [Compatibility matrix](../process/compatibility-matrix.md) | support bundle JSON, `artifacts/transfer-fixtures/catalog.json`, `artifacts/performance-gates/report.json`, `artifacts/compatibility-matrix/report.json`, `release-publish/release-evidence-ledger.json` |
| End-to-end recovery and durability classification | `npm run maintainer:recovery:drill` | [Recovery and durability drill](../process/recovery-durability-drill.md), [Workspace integrity audits](../process/workspace-integrity-audits.md), [Compatibility matrix](../process/compatibility-matrix.md) | `artifacts/recovery-drill/report.json` |
| Long-lived workspace backup, restore, and retention policy | `npm run maintainer:durability:check` | [Durability stewardship guide](../process/durability-stewardship.md), [Recovery and durability drill](../process/recovery-durability-drill.md), [Support bundles](../process/support-bundles.md), [Compatibility matrix](../process/compatibility-matrix.md) | JSON report printed to stdout, `artifacts/recovery-drill/report.json`, `artifacts/compatibility-matrix/report.json` |
| Machine-readable validation handoff for reviewer or maintainer audit | `npm run maintainer:validation:receipt -- --profile <id> --output-path <path>` | [Validation receipts](../process/validation-receipts.md), [Contributor validation sandbox](../contributors/validation-sandbox.md), [Local validation](../process/local-validation.md) | receipt JSON plus the repo-owned validation artifacts named inside it |
| Public fixture or generated evidence ownership and refresh map | `npm run maintainer:provenance:ledger` | [Fixture provenance ledger](../process/fixture-provenance-ledger.md), [Local validation](../process/local-validation.md) | `artifacts/fixture-provenance-ledger/report.json` |
| Cross-surface reviewer handoff | `npm run maintainer:review:dossier -- --validation-receipt <path> --issue-kit-dir <dir> --output-dir <dir>` | [Review dossier pack](../process/review-dossier-pack.md), [Issue reproduction kits](issue-reproduction-kits.md), [Fixture provenance ledger](../process/fixture-provenance-ledger.md) | `review-dossier.json`, `review-dossier.md` |
| Drill-derived public-safe recovery replay pack | `npm run maintainer:recovery:fixtures` | [Recovery incident fixtures](../process/recovery-incident-fixtures.md), [Recovery and durability drill](../process/recovery-durability-drill.md) | `artifacts/recovery-incident-fixtures/report.json` |
| Issue-ready public-safe handoff kit | `npm run maintainer:issue-kit -- --support-bundle <path> --output-dir <dir>` | [Issue reproduction kits](issue-reproduction-kits.md), [Support bundles](../process/support-bundles.md) | `issue-summary.md`, `issue-reproduction-kit.json`, `evidence/support-bundle/`, copied repo-owned evidence under `evidence/` |

## Issue Intake Rules

- Start with `./scripts/verify-local.sh` unless the symptom is clearly narrower.
- Run `npm run maintainer:temp-hygiene` before broad shell cleanup when `No space left on device`, stale `900project-*` verifier targets, or repo-prefixed temp buildup are the likely cause.
- Run `npm run maintainer:artifact-hygiene` before manual repo-root cleanup when generated evidence or release directories inside the checkout are the likely cause.
- Run `npm run maintainer:duplicate-copy-hygiene` before deleting suspicious `* 2.*` or `* 3.*` files when stale untracked copies may be shadowing tracked repo content.
- Use `SUPPORT.md` and `SECURITY.md` before asking for private workspaces, exploit details, secrets, local absolute paths, or other sensitive evidence in public.
- Run `npm run maintainer:evidence:freshness` before trusting renamed maintainer artifacts or updated continuation-status docs.
- Run `npm run contributor:validation:sandbox` before trusting a contributor-facing validation recipe that references recovery fixtures, compatibility reports, or performance evidence.
- Use `npm run fixtures:transfer:smoke` before inventing a private reproduction for import/export reports.
- Use `npm run compatibility:matrix:run` when an older workspace or `.900proj` bundle is part of the report.
- Use `npm run release:boundary` when the question is about capability scope, updater build gating, workflow secret scope, or child-build env scope.
- Use `npm run maintainer:recovery:fixtures` when the issue already has a drill-classified recovery state and the next need is a public-safe replay pack rather than another private corruption rebuild.
- Use `npm run maintainer:durability:check` when the question is about backup rotation, restore-verification cadence, `.900proj` retention, or how long repo-owned recovery evidence should be kept.
- Use `npm run maintainer:validation:receipt -- --profile <id> --output-path <path>` when the next need is not another validation run but one machine-readable record of which repo-owned validation profile, commands, artifacts, and caveats actually apply.
- Use `npm run maintainer:provenance:ledger` when the next need is to identify which repo-owned artifact family owns a public-safe path, which command refreshes it, or whether a missing artifact is expected.
- Use `npm run maintainer:review:dossier -- --validation-receipt <path> --issue-kit-dir <dir> --output-dir <dir>` when the next need is one public-safe reviewer pack that spans issue-kit, compatibility, performance, release, or recovery evidence at the same time.
- Stop and document the external blocker when the issue is missing Apple credentials, GitHub release permissions, or a billing-blocked CI run.

## Release Lookup And Recovery

Use this order:

1. Read [Release process](../process/release.md).
2. Inspect `release-publish/release-evidence-ledger.json`.
3. Run `npm run release:verify:publish` before treating a staged release set as valid.
4. Run `npm run release:witness -- --ledger-path <path> --output-dir <dir>` when a reviewer or maintainer needs one auditable release-provenance folder.
5. Use `npm run release:ledger` or `npm run release:publish:assets` only when you need to rebuild or verify the evidence path.
6. Use [Release rollback drill](../process/release-rollback-drill.md) when one artifact or one publish step is wrong.
7. Use `./scripts/merge-sprint-pr.sh` or an equivalent wait-first flow so merge closeout still checks PR status and post-merge `main` CI.

## Support Interpretation

Treat support artifacts as routing aids, not as a substitute for the owning docs:

- Use the support bundle to confirm whether repo-owned evidence is present and which summaries are already safe to share.
- Use `npm run maintainer:issue-kit -- --support-bundle <path> --output-dir <dir>` when the handoff needs one issue-ready folder rather than a raw support bundle alone.
- Use the integrity audit to decide whether a workspace-health problem blocks further debugging.
- Use `npm run maintainer:recovery:drill` when the question is not just "is this workspace healthy?" but "which recovery path is still safe and deterministic from repo-owned tools alone?"
- Use `npm run maintainer:durability:check` when the question is not just "can I recover this once?" but "what ongoing backup, verification, and retention cadence should I follow for long-lived offline workspaces?"
- Use `npm run maintainer:temp-hygiene` when the question is not about portable-state durability but about one-machine disk pressure or stale repo-prefixed temp artifacts from repeated local verification.
- Use `npm run maintainer:artifact-hygiene` when the question is not about portable-state durability or system temp roots but about generated release, witness, or evidence directories inside the checkout.
- Use `npm run maintainer:duplicate-copy-hygiene` when the question is not about generated artifacts or temp roots but about stale untracked duplicate files shadowing tracked repo content in the working tree.
- Use `npm run maintainer:validation:receipt -- --profile <id> --output-path <path>` when a reviewer or future maintainer needs one exact handoff artifact instead of reconstructing what was run from prose, CI summaries, or memory.
- Use `npm run maintainer:provenance:ledger` when a support bundle or reviewer question depends on knowing which repo-owned command owns the named public-safe artifact path.
- Use `npm run maintainer:review:dossier -- --validation-receipt <path> --issue-kit-dir <dir> --output-dir <dir>` when one review claim crosses support, fixture, compatibility, performance, recovery, or release evidence and a single public-safe folder is easier to audit than several detached artifacts.
- Use `npm run maintainer:recovery:fixtures` when contributors or reviewers need one public-safe replay pack derived from the drill instead of raw scenario directories.
- Use `artifacts/transfer-fixtures/catalog.json`, `artifacts/performance-gates/report.json`, `artifacts/compatibility-matrix/report.json`, and `release-publish/release-evidence-ledger.json` as the repo-owned evidence set behind the support story.
- If the support bundle points at missing repo-owned evidence, record that explicitly instead of pretending the artifact exists.

## Closeout

- Record the exact commands run.
- Record the doc path consulted first.
- Record the artifact path, or state clearly that the artifact is intentionally absent.
- Confirm whether the result reproduced locally, in PR CI, or in post-merge `main` CI.
- Update [LEARNINGS.md](../../LEARNINGS.md), [Maintainer evidence freshness](evidence-freshness.md), and the current closeout note when the maintainer contract changes.

## Closeout State

Sprint 67 closed the repo-owned status surface after Sprint 66 completed the final product slice. There is no active continuation slice. Keep `Remaining ordered continuation after Sprint 67: none.` explicit in [Post-v1.1 additional scope plan](../roadmaps/post-v1.1-additional-scope-plan.md) instead of inventing ad hoc maintainer rituals.

Sprint 68 through Sprint 72 are standalone follow-ons that add temp-artifact hygiene, repo-artifact hygiene, warning-free verifier cleanup, duplicate-copy hygiene, and public-release foundation metadata without reopening the ordered continuation lane. Keep those routes documented in [Temp artifact hygiene](../process/temp-artifact-hygiene.md), [Repo artifact hygiene](../process/repo-artifact-hygiene.md), [Duplicate copy hygiene](../process/duplicate-copy-hygiene.md), [Release boundary regressions](../process/release-boundary-regressions.md), the [Local validation](../process/local-validation.md) notes, and the latest standalone sprint note rather than turning them into generic cleanup, support, or markup policy.
