# Maintainer Handoff Pack

This pack is the repo-native starting point for a fresh maintainer. Use it to orient yourself, choose the right validation path, decide whether a release or recovery action is appropriate, and find the continuity docs for the completed post-polish lane without relying on chat history.

## First Read Order

1. [Repository layout](../architecture/repo-layout.md)
2. [Architecture overview](../architecture/overview.md)
3. [License](../../LICENSE) and [Notice](../../NOTICE)
4. [Code of conduct](../../CODE_OF_CONDUCT.md)
5. [Governance](../../GOVERNANCE.md)
6. [Support](../../SUPPORT.md)
7. [Security policy](../../SECURITY.md)
8. [Sprint workflow](../process/sprint-workflow.md)
9. [Local validation](../process/local-validation.md)
10. [Temp artifact hygiene](../process/temp-artifact-hygiene.md)
11. [Repo artifact hygiene](../process/repo-artifact-hygiene.md)
12. [Duplicate copy hygiene](../process/duplicate-copy-hygiene.md)
13. [Issue triage guide](issue-triage.md)
14. [Maintainer ops kit](ops-kit.md)
15. [Maintainer evidence freshness](evidence-freshness.md)
16. [Issue reproduction kits](issue-reproduction-kits.md)
17. [Release witness pack](../process/release-witness-pack.md)
18. [Recovery and durability drill](../process/recovery-durability-drill.md)
19. [Durability stewardship guide](../process/durability-stewardship.md)
20. [Validation receipts](../process/validation-receipts.md)
21. [Fixture provenance ledger](../process/fixture-provenance-ledger.md)
22. [Review dossier pack](../process/review-dossier-pack.md)
23. [Maintainer rotation drill](rotation-drill.md)

## Architecture Map

Use these docs as the system map instead of trying to infer ownership from file names alone.

| Need | Primary doc | Why it matters |
| --- | --- | --- |
| Repo shape and ownership boundaries | [Repository layout](../architecture/repo-layout.md) | Maps `src/`, `src-tauri/`, `docs/`, `scripts/`, and `tests/` to their expected owners. |
| Product contract and layer boundaries | [Architecture overview](../architecture/overview.md) | Explains the Svelte shell, Tauri IPC boundary, Rust backend, offline-first constraints, and sprint-by-sprint system growth. |
| Public repo license, governance, support, and security | [License](../../LICENSE), [Notice](../../NOTICE), [Code of conduct](../../CODE_OF_CONDUCT.md), [Governance](../../GOVERNANCE.md), [Support](../../SUPPORT.md), [Security policy](../../SECURITY.md) | Routes public contributors and maintainers before issues, private reports, release credentials, or support evidence widen beyond public-safe boundaries. |
| Import/export, merge, fixtures, and attachment-review history | [Backup, export, import, and merge](../architecture/backup-export-import-and-merge.md) | Covers the import-review lane, transfer semantics, public fixture strategy, and maintainer-facing handoff/export surfaces. |
| Attachment preview and localized shell behavior | [Attachments and globalization](../architecture/attachments-and-globalization.md) | Useful when a report involves preview behavior, fallback reasons, locale regressions, or attachment-open/reveal flows. |
| Release and hardening architecture | [MVP hardening and release](../architecture/mvp-hardening-and-release.md) | Connects the release workflow, updater/notarization constraints, evidence ledger, and maintainer-side release discipline. |
| Public-safe diagnostics and support artifacts | [Support bundles](../process/support-bundles.md) | Defines what the Sprint 44 support bundle includes, what it excludes, and how repo-evidence pointers and warning diagnostics should be interpreted. |
| Workspace-health review and repair boundary | [Workspace integrity audits](../process/workspace-integrity-audits.md) | Explains the Sprint 45 audit report, the current finding taxonomy, and why orphan-blob pruning is the only explicit repair action. |
| Schema and bundle compatibility policy | [Compatibility matrix](../process/compatibility-matrix.md) | Explains the Sprint 46 forward-load contract, generated compatibility report, supported schema versions, and explicit unsupported legacy case. |
| Scale evidence and backend-owned performance scope | [Performance gates](../process/performance-gates.md) | Defines the current scale harness, artifact outputs, and what the performance claims do and do not prove. |
| Capability and release-secret regression contract | [Release boundary regressions](../process/release-boundary-regressions.md) | Defines the Sprint 47 command that proves capability scope, updater build gating, and workflow/child-build secret boundaries. |
| Sprint 48 symptom-first maintainer router | [Maintainer ops kit](ops-kit.md) | Routes issue intake, validation, release evidence lookup, rollback choice, and support interpretation through repo-owned docs and commands. |
| Sprint 53 evidence-map drift boundary | [Maintainer evidence freshness](evidence-freshness.md) | Keeps the active maintainer docs, artifact names, and final closeout-status wording aligned with the repo-owned command surface. |
| Sprint 54 recovery-state replay pack | [Recovery incident fixtures](../process/recovery-incident-fixtures.md) | Turns drill-derived recoverable, blocked, and manual-intervention cases into public-safe replay artifacts without copying private workspaces. |
| Sprint 48 repo-only takeover rehearsal | [Maintainer rotation drill](rotation-drill.md) | Exercises the current maintainer surface in one repeatable drill before later issue-handoff and release-witness lanes build on top of it. |
| Sprint 49 public-safe issue handoff packager | [Issue reproduction kits](issue-reproduction-kits.md) | Defines the repo-owned command that turns one support bundle plus public-safe repo evidence into one issue-ready attachment set. |
| Sprint 50 release-provenance handoff packager | [Release witness pack](../process/release-witness-pack.md) | Defines the repo-owned command that turns release evidence, publish deltas, updater provenance, and optional GitHub release state into one auditable witness folder. |
| Sprint 51 end-to-end recovery classifier | [Recovery and durability drill](../process/recovery-durability-drill.md) | Defines the repo-owned command that chains backup, import, integrity audit, compatibility validation, and explicit repair boundaries into one drill report. |
| Sprint 56 long-lived workspace stewardship contract | [Durability stewardship guide](../process/durability-stewardship.md) | Defines the repo-owned backup rotation, restore-verification cadence, `.900proj` retention, and issue-safe recovery evidence rules for long-lived offline workspaces. |
| Sprint 58 public artifact ownership map | [Fixture provenance ledger](../process/fixture-provenance-ledger.md) | Defines which repo-owned command owns each public-safe fixture or generated evidence family, how it is refreshed, and what is safe to retain. |
| Sprint 59 cross-surface reviewer handoff packager | [Review dossier pack](../process/review-dossier-pack.md) | Defines the repo-owned command that turns validation receipts, issue-kit or fixture-family context, and reviewed repo evidence into one public-safe dossier. |

## Validation Entrypoints

Start with the narrowest command that can answer the question.

| Question | First command or doc | Follow-up evidence |
| --- | --- | --- |
| "Did this sprint break the normal repo contract?" | `./scripts/verify-local.sh` | See [Local validation](../process/local-validation.md) for runner fallbacks, Cargo target isolation, and known Codex-local Node stalls. |
| "Did disk pressure or stale repo temp artifacts cause the failure?" | `npm run maintainer:temp-hygiene` | Inspect [Temp artifact hygiene](../process/temp-artifact-hygiene.md), [Local validation](../process/local-validation.md), and the JSON report printed by the command before treating the failure as a product regression. |
| "Did generated repo-local evidence or release directories cause the failure or clutter?" | `npm run maintainer:artifact-hygiene` | Inspect [Repo artifact hygiene](../process/repo-artifact-hygiene.md), [Local validation](../process/local-validation.md), and the JSON report printed by the command before deleting repo-local generated artifacts by hand. |
| "Did suspicious untracked duplicate copies shadow tracked repo files?" | `npm run maintainer:duplicate-copy-hygiene` | Inspect [Duplicate copy hygiene](../process/duplicate-copy-hygiene.md), [Local validation](../process/local-validation.md), and the JSON report printed by the command before deleting `* 2.*` or `* 3.*` files by hand. |
| "Does the maintainer evidence map still match the repo-owned artifact paths?" | `npm run maintainer:evidence:freshness` | Inspect [Maintainer evidence freshness](evidence-freshness.md), [Local validation](../process/local-validation.md), and the JSON report printed by the command. |
| "Does the contributor-safe first-change lane still match the docs?" | `npm run contributor:starter:check` | Inspect [Community contributor starter kit](../contributors/starter-kit.md), [Local validation](../process/local-validation.md), and the JSON report printed by the command. |
| "Does the contributor validation sandbox still match the docs?" | `npm run contributor:validation:sandbox` | Inspect [Contributor validation sandbox](../contributors/validation-sandbox.md), [Local validation](../process/local-validation.md), and the JSON report printed by the command. |
| "Does the full maintainer route still hang together?" | `npm run maintainer:rotation:drill` | Inspect [Maintainer rotation drill](rotation-drill.md), [Maintainer ops kit](ops-kit.md), and the JSON report printed by the command. |
| "Did import/export or attachment-review behavior regress?" | `pnpm run fixtures:transfer:smoke` | Inspect [Transfer fixtures](../process/transfer-fixtures.md) and `artifacts/transfer-fixtures/catalog.json`. |
| "Did a scale-sensitive backend path regress?" | `npm run performance:gates:run` | Inspect [Performance gates](../process/performance-gates.md) and `artifacts/performance-gates/report.json`. |
| "Did a workspace schema or `.900proj` version contract regress?" | `npm run compatibility:matrix:run` | Inspect [Compatibility matrix](../process/compatibility-matrix.md) and `artifacts/compatibility-matrix/report.json`. |
| "Did a capability, updater, or release-secret boundary drift?" | `npm run release:boundary` | Inspect [Release boundary regressions](../process/release-boundary-regressions.md) and the JSON report printed by the command, especially `status`, `checks`, and `checkedFiles`. |
| "Does the public repo metadata route issues and reports correctly?" | [License](../../LICENSE), [Notice](../../NOTICE), [Governance](../../GOVERNANCE.md), [Support](../../SUPPORT.md), [Security policy](../../SECURITY.md), [Code of conduct](../../CODE_OF_CONDUCT.md) | Confirm public docs do not ask for private workspaces, secrets, local absolute paths, or release credentials in public issues. |
| "Did release artifact structure or updater manifests drift?" | `npm run release:verify:publish -- ...` | Use [Release process](../process/release.md) and `release-publish/release-evidence-ledger.json`. |
| "Do I need one auditable release witness folder?" | `npm run release:witness -- --ledger-path <path> --output-dir <dir>` | Inspect [Release witness pack](../process/release-witness-pack.md), then attach `release-witness/release-witness.json` plus the copied `release-witness/evidence/` folder. |
| "Do I need a public-safe issue artifact or support snapshot?" | [Support bundles](../process/support-bundles.md) | Export a support bundle from the app and capture the resulting JSON plus any referenced repo-evidence files. |
| "Do I need one issue-ready public-safe handoff folder?" | `npm run maintainer:issue-kit -- --support-bundle <path> --output-dir <dir>` | Inspect [Issue reproduction kits](issue-reproduction-kits.md), then attach `issue-summary.md`, `issue-reproduction-kit.json`, the copied support bundle, and any copied repo-owned evidence under `evidence/`. |
| "Is this workspace structurally healthy before I debug anything else?" | [Workspace integrity audits](../process/workspace-integrity-audits.md) | Run the in-app integrity audit and collect the finding codes, evidence counts, and any explicit repair action you used. |
| "Which recovery path is still safe, deterministic, and repo-owned?" | `npm run maintainer:recovery:drill` | Inspect [Recovery and durability drill](../process/recovery-durability-drill.md), then attach `artifacts/recovery-drill/report.json` and the scenario artifacts referenced by that report. |
| "What is the current durable retention and restore-verification contract for long-lived workspaces?" | `npm run maintainer:durability:check` | Inspect [Durability stewardship guide](../process/durability-stewardship.md), [Recovery and durability drill](../process/recovery-durability-drill.md), and `artifacts/recovery-drill/report.json` before widening the answer beyond repo-owned evidence. |
| "Do I need one machine-readable record of what validation profile and evidence were actually used?" | `npm run maintainer:validation:receipt -- --profile <id> --output-path <path>` | Inspect [Validation receipts](../process/validation-receipts.md), then attach the generated receipt JSON alongside the validation artifacts it names. |
| "Which repo-owned artifact family owns this public-safe path and how do I refresh it?" | `npm run maintainer:provenance:ledger` | Inspect [Fixture provenance ledger](../process/fixture-provenance-ledger.md), then attach `artifacts/fixture-provenance-ledger/report.json` when ownership or retention is part of the handoff. |
| "Do I need one public-safe reviewer folder because the claim spans issue, release, recovery, compatibility, or performance evidence?" | `npm run maintainer:review:dossier -- --validation-receipt <path> --issue-kit-dir <dir> --output-dir <dir>` | Inspect [Review dossier pack](../process/review-dossier-pack.md), then attach `review-dossier.json`, `review-dossier.md`, and the copied dossier evidence. |
| "Do I need a drill-derived public-safe recovery replay pack?" | `npm run maintainer:recovery:fixtures` | Inspect [Recovery incident fixtures](../process/recovery-incident-fixtures.md), then attach `artifacts/recovery-incident-fixtures/report.json` and the listed incident metadata instead of copying private workspace state. |
| "Do I need the full release or rollback operator path?" | [Release process](../process/release.md) | Use [Release rollback drill](../process/release-rollback-drill.md) for recovery or rehearsal. |
| "What sprint context explains this behavior?" | `docs/sprints/` | Start with [Sprint 67](../sprints/sprint-67-final-closeout.md), [Sprint 66](../sprints/sprint-66-print-ready-pdf-layout-system.md), [Sprint 65](../sprints/sprint-65-pointer-drag-drop-and-dependency-visuals.md), and [Sprint 64](../sprints/sprint-64-budget-actuals-and-expense-tracking.md). |

## Release Decision Tree

Use this when deciding whether to stay in normal validation, enter release rehearsal, or stop and recover.

1. If the change is ordinary product or maintainer work, run `./scripts/verify-local.sh` first.
2. If the touched area includes import/export or attachment-review behavior, run `pnpm run fixtures:transfer:smoke`.
3. If the touched area includes large-workspace, preview, export, or conflict-generation performance claims, run `npm run performance:gates:run`.
4. If the work is release-bound, read [Release process](../process/release.md) before touching workflow inputs or publish assets.
5. If you only need to verify a staged release set, use `npm run release:verify:publish -- ...` rather than improvising manual checksum checks.
6. If a reviewer needs one auditable provenance folder, run `npm run release:witness -- --ledger-path <path> --output-dir <dir>`.
7. If a draft release or one artifact is wrong, stop and switch to [Release rollback drill](../process/release-rollback-drill.md).
8. If the issue depends on Apple credentials, signing secrets, or GitHub release permissions that are not available, stop and document the missing external dependency rather than widening local scripts or hard-coding maintainer-specific paths.

## Continuity Map

- Completed continuation lane and closeout state: [Post-v1.1 execution plan](../roadmaps/post-v1.1-execution-plan.md)
- Sprint-by-sprint deliverables: [Post-v1.1 implementation map](../roadmaps/post-v1.1-implementation-map.md)
- Final ordered-lane record: [Post-v1.1 additional scope plan](../roadmaps/post-v1.1-additional-scope-plan.md)
- Maintainer operations router: [Maintainer ops kit](ops-kit.md)
- Maintainer evidence drift guard: [Maintainer evidence freshness](evidence-freshness.md)
- Recovery-state replay pack: [Recovery incident fixtures](../process/recovery-incident-fixtures.md)
- Issue-ready public-safe handoff: [Issue reproduction kits](issue-reproduction-kits.md)
- Release provenance handoff: [Release witness pack](../process/release-witness-pack.md)
- Recovery classification drill: [Recovery and durability drill](../process/recovery-durability-drill.md)
- Long-lived workspace stewardship contract: [Durability stewardship guide](../process/durability-stewardship.md)
- Validation handoff contract: [Validation receipts](../process/validation-receipts.md)
- Fixture and evidence ownership map: [Fixture provenance ledger](../process/fixture-provenance-ledger.md)
- Review handoff composition contract: [Review dossier pack](../process/review-dossier-pack.md)
- Repo-only takeover drill: [Maintainer rotation drill](rotation-drill.md)
- Contributor validation sandbox: [Contributor validation sandbox](../contributors/validation-sandbox.md)
- There is no active continuation slice.
- Latest standalone follow-on sprint note: [Sprint 72](../sprints/sprint-72-public-release-foundations.md)
- Previous standalone follow-on sprint note: [Sprint 71](../sprints/sprint-71-duplicate-copy-hygiene.md)
- Earlier standalone follow-on sprint note: [Sprint 70](../sprints/sprint-70-iframe-warning-cleanup.md)
- Latest closeout sprint note: [Sprint 67](../sprints/sprint-67-final-closeout.md)
- Final product slice note: [Sprint 66](../sprints/sprint-66-print-ready-pdf-layout-system.md)
- Ordered continuation after Sprint 67: [Post-v1.1 additional scope plan](../roadmaps/post-v1.1-additional-scope-plan.md)
- Previous maintainer baseline: [Sprint 43](../sprints/sprint-43-open-source-maintainer-handoff-pack.md)

## Operating Rules

- Prefer repo-owned scripts, fixtures, and generated evidence over maintainer memory.
- Keep diagnostics public-release-safe. Do not copy workspace data, attachments, secrets, or local absolute paths into issues by default.
- Route public collaboration through `CODE_OF_CONDUCT.md`, `GOVERNANCE.md`, `SUPPORT.md`, and `SECURITY.md` before asking contributors for broader evidence or private channels.
- Prefer the support bundle plus `npm run maintainer:issue-kit -- --support-bundle ... --output-dir ...` over ad hoc screenshots or copied logs when a public-safe issue artifact is sufficient.
- Use [Temp artifact hygiene](../process/temp-artifact-hygiene.md) before broad shell cleanup when the problem is repo-prefixed temp buildup or local disk pressure from repeated verifier runs.
- Use [Repo artifact hygiene](../process/repo-artifact-hygiene.md) before manual deletion inside the checkout when the problem is generated review, release, or evidence directories rather than system temp buildup.
- Use [Duplicate copy hygiene](../process/duplicate-copy-hygiene.md) before deleting suspicious `* 2.*` or `* 3.*` files when the problem is stale untracked copies shadowing tracked repo content.
- Separate portable-state durability from one-machine troubleshooting. Use the durability stewardship guide for backup rotation, restore cadence, and bundle retention; use local-validation notes for machine-specific stalls, disk pressure, or placeholder worktree issues.
- Treat Codex-desktop, dataless-placeholder, or one-machine `node_modules` recovery notes in [Local validation](../process/local-validation.md) as environment-specific troubleshooting, not as the default maintainer contract.
- When the environment itself is suspect, record the exact command, runner path, and symptom instead of claiming the repo is broken from a stalled local session alone.
- When a problem crosses validation, release, or fixture boundaries, collect the smallest reproducible evidence set first and then use [Issue triage guide](issue-triage.md).
