# Issue Triage Guide

Use this guide when a fresh maintainer needs to decide whether a report is a local-environment problem, a documented limitation, or a repo issue that needs a reproducible follow-up.

## Triage Rules

- Reproduce with the narrowest repo-owned command that matches the symptom.
- Prefer public fixtures, generated reports, and script output over screenshots or memory.
- Keep issue evidence scrubbed of workspace content, attachment blobs, secrets, and maintainer-local absolute paths.
- Separate portable-state durability from local machine troubleshooting. Backup rotation, restore cadence, and `.900proj` retention questions should route through the durability stewardship guide before they get filed as product defects.
- Separate validation proof from validation recollection. If the real problem is "what exactly did we run?" or "which artifact backed this review claim?", route through the validation-receipts lane before widening the investigation.
- Stop once you have enough evidence to route the problem. Do not keep widening the investigation without a clearer hypothesis.

## Symptom Playbooks

| Symptom | First docs or scripts | Evidence to collect | Stop and open a repo issue when |
| --- | --- | --- | --- |
| Baseline validation fails or stalls | [Local validation](../process/local-validation.md), `./scripts/verify-local.sh` | Exact command, whether default/local-bin/`VERIFY_FRONTEND_RUNNER=npm-exec` path was used, failing step name, stderr text, and whether the behavior reproduces outside the Codex desktop environment | The same repo-owned step fails cleanly on a healthy machine or in CI, or a new failure mode is not already explained by the local-validation doc |
| Import/export or attachment-review regression | [Transfer fixtures](../process/transfer-fixtures.md), `pnpm run fixtures:transfer:smoke` | Fixture case name, `artifacts/transfer-fixtures/catalog.json` entry, failing smoke step, expected vs actual counts or preview behavior, and related sprint note if known | A public fixture reproduces the regression, or the existing fixture library cannot represent a real bug without manual private data |
| Large-workspace or export performance regression | [Performance gates](../process/performance-gates.md), `npm run performance:gates:run` | `artifacts/performance-gates/report.json`, gate category, threshold crossed, actual timing/bytes, machine note if unusually constrained | The report crosses a documented threshold on a healthy maintainer machine, or a new scale-sensitive path lacks any gate coverage |
| Release verification or publish-asset mismatch | [Release process](../process/release.md), `npm run release:verify:publish -- ...`, `npm run release:witness -- ...`, `npm run release:publish:assets -- ...` | Release tag, variant affected, manifest mismatch or checksum error, whether the issue is staged-artifact, updater-manifest, upload-path specific, or external-release drift, plus `release-publish/release-evidence-ledger.json` and `release-witness/release-witness.json` when available | The verified publish path fails with a reproducible asset or manifest mismatch that is not caused by missing credentials or an intentionally partial recovery run |
| Release recovery question after one bad artifact or interrupted publish | [Release rollback drill](../process/release-rollback-drill.md) | Which rollback path you chose, whether `release-downloads/` and `release-publish/` are intact, and what changed after the rerun | The documented rollback paths cannot recover a reproducible case without undocumented manual surgery |
| Need a public-safe support artifact for an issue or maintainer handoff | [Support bundles](../process/support-bundles.md) | The exported support-bundle JSON, any warning diagnostics, the exact repo-evidence pointers it reports, and the manual reproduction steps that still matter outside the bundle | The bundle contract itself is wrong, unexpectedly includes private content, or points at missing repo-owned evidence that should exist in a healthy clone |
| Need one issue-ready public-safe handoff folder | [Issue reproduction kits](issue-reproduction-kits.md), `npm run maintainer:issue-kit -- --support-bundle <path> --output-dir <dir>` | `issue-summary.md`, `issue-reproduction-kit.json`, the requested evidence categories, copied repo-owned evidence, and any explicit missing-evidence entries | The issue kit widens beyond the public-safe contract, omits requested safe evidence, or still cannot capture the bug without private workspace content |
| Contributor-safe validation route is unclear or docs disagree | [Contributor validation sandbox](../contributors/validation-sandbox.md), `npm run contributor:validation:sandbox` | JSON report printed to stdout, the exact command profile you expected to use, and the doc path that no longer matches it | The contributor-safe validation lane no longer explains which public-safe command set applies, or the documented lane drifts from the current repo-owned scripts |
| Need to prove the workspace itself is healthy before debugging higher-level behavior | [Workspace integrity audits](../process/workspace-integrity-audits.md) | Integrity status, finding codes, evidence counts, and whether the explicit orphan-blob repair action changed the report | The same structural finding reappears after the documented repair path, or the audit reports corruption that the current docs do not explain or route |
| Need one end-to-end answer for whether recovery is recoverable, blocked, or manual-only | [Recovery and durability drill](../process/recovery-durability-drill.md), `npm run maintainer:recovery:drill` | `artifacts/recovery-drill/report.json`, scenario classification, blocked step if any, repair action used if any, and the linked compatibility or integrity artifact paths | The repo-owned drill no longer classifies a supported recovery route clearly, or a maintainer still needs undocumented authority to decide what to do next |
| Need long-lived-workspace backup, restore, or retention guidance | [Durability stewardship guide](../process/durability-stewardship.md), `npm run maintainer:durability:check` | JSON report from the command, `artifacts/recovery-drill/report.json`, `artifacts/compatibility-matrix/report.json`, support-bundle or issue-kit path if one exists, and whether the question is about portable state or one machine | The documented stewardship contract no longer matches the maintained repo evidence, or a maintainer still needs private shell notes to answer routine durability questions |
| Need one machine-readable record of what validation profile, commands, artifacts, and caveats were actually used | [Validation receipts](../process/validation-receipts.md), `npm run maintainer:validation:receipt -- --profile <id> --output-path <path>` | Receipt JSON, the named validation profile, the listed artifact paths, and whether the question is about contributor or maintainer validation work | A reviewer still has to reconstruct the validation story from chat, CI summaries, or memory because the repo-owned receipt contract is missing, wrong, or too vague |
| Need a public-safe replay artifact for one drill-classified recovery state | [Recovery incident fixtures](../process/recovery-incident-fixtures.md), `npm run maintainer:recovery:fixtures` | `artifacts/recovery-incident-fixtures/report.json`, selected incident metadata, classification, synthetic-provenance notes, and the linked drill scenario path | The replay pack cannot be produced from repo-owned drill artifacts alone, widens into private workspace content, or still leaves contributors recreating corruption manually |
| Older workspace or `.900proj` bundle no longer opens or imports | [Compatibility matrix](../process/compatibility-matrix.md), `npm run compatibility:matrix:run` | `artifacts/compatibility-matrix/report.json`, failing schema version, whether the case is supported or explicitly unsupported, and the exact migration/import error text | A supported workspace or bundle schema case now fails, or the repo no longer explains an expected unsupported case clearly |
| Import-review handoff or reviewed-selection confusion | [Sprint 35](../sprints/sprint-35-import-review-handoff-export.md), [Backup, export, import, and merge](../architecture/backup-export-import-and-merge.md) | Whether the issue is shell summary, exported JSON, or retry-payload alignment; the reviewed conflict identifiers involved; and the expected vs actual selected-action summary | The exported handoff artifact or visible summary diverges from the retry payload derived from the same selection state |
| Preview/open/reveal behavior differs by file type or locale | [Attachments and globalization](../architecture/attachments-and-globalization.md) | Attachment type, action attempted, fallback reason shown, locale if relevant, and whether the issue occurs on local preview, incoming preview, or open/reveal commands | The fallback reason is incorrect, missing, or regressed for a supported path, or the docs no longer describe the current boundary |
| CI, PR, or merge-guard workflow confusion | [Sprint workflow](../process/sprint-workflow.md), `./scripts/merge-sprint-pr.sh <pr-number>` | Branch name, PR number, workflow URL, failing job/check name, and whether the problem is CI logic vs external service state | The documented PR or post-merge flow cannot be completed without undocumented branch or workflow steps |

## Evidence Checklist

Before filing a repo issue, try to include:

- exact command(s) run
- doc or sprint note already consulted
- fixture or artifact path when applicable
- requested issue-kit evidence categories when `maintainer:issue-kit` was used
- expected behavior
- actual behavior
- whether the result reproduces in CI, a normal terminal, or only one environment

## When Not To File Yet

- The problem is already a documented environment limitation in [Local validation](../process/local-validation.md) and you have not checked a healthier runner.
- The question is about one machine's disk pressure, temp-directory cleanup, placeholder checkout hydration, or stalled local toolchain behavior rather than portable workspace durability.
- The failure is caused by missing external credentials or permissions for release/notarization/publish work.
- The report depends on private workspace data and no public fixture, support bundle, or sanitized issue kit exists yet.

In those cases, record the blocked condition and either switch to a healthier validation path or create the missing sanitized reproduction first.
