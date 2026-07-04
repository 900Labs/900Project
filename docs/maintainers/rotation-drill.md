# Maintainer Rotation Drill

Sprint 48 adds one repo-only rotation drill so a fresh maintainer can prove they know how to route issues, choose fixtures, verify contributor validation boundaries, identify which repo-owned artifact family owns a public-safe path, verify release evidence, build a release witness pack, classify recovery paths, answer long-lived-workspace durability questions, publish a public-safe recovery replay pack, choose rollback paths, build a public-safe issue kit, produce one machine-readable validation handoff, assemble one public review dossier, interpret support artifacts, and close out a sprint using only repo docs and scripts.

## First Command

Run the repo-owned drill verifier first:

```bash
npm run maintainer:rotation:drill
```

That command checks that the current maintainer docs, commands, and scenario routing surface still exist together.

When a branch changes maintainer docs or artifact names, run `npm run maintainer:evidence:freshness` before trusting the drill output. The drill proves the route still exists; the evidence-freshness guard proves the route still points at the right filenames and active sprint context.

## Drill Sequence

### 1. Baseline Validation Route

1. Start from [Maintainer handoff pack](handoff-pack.md).
2. Read [Issue triage guide](issue-triage.md).
3. Run `./scripts/verify-local.sh`.
4. If disk pressure or stale `900project-*` targets are the likely blocker, run `npm run maintainer:temp-hygiene` before widening the investigation.
5. If generated evidence or release directories inside the checkout are the likely blocker, run `npm run maintainer:artifact-hygiene` before manual repo-root cleanup.
6. If the report later becomes sprint work, verify that the closeout path still expects `./scripts/merge-sprint-pr.sh` and post-merge `main` CI.

Evidence to record:

- exact `./scripts/verify-local.sh` outcome
- JSON output from `npm run maintainer:temp-hygiene` when disk pressure or stale verifier targets were part of the route
- JSON output from `npm run maintainer:artifact-hygiene` when generated repo-local evidence or release directories were part of the route
- whether the result reproduced in PR CI or post-merge `main` CI
- the first doc consulted

### 2. Fixture And Compatibility Route

1. For contributor-safe lane drift, run `npm run contributor:validation:sandbox` and `npm run contributor:starter:check`.
2. For import/export behavior, run `npm run fixtures:transfer:smoke`.
3. For older workspace or bundle claims, run `npm run compatibility:matrix:run`.
4. Record the owning artifact path:
   - `artifacts/transfer-fixtures/catalog.json`
   - `artifacts/compatibility-matrix/report.json`
5. When the question becomes "who owns this artifact and how do I refresh it?", run `npm run maintainer:provenance:ledger`.
6. Record `artifacts/fixture-provenance-ledger/report.json` when ownership, retention, or missing-artifact status is part of the handoff.

Stop and route the issue only after you know whether it is a fixture-backed regression, a supported compatibility regression, or an explicitly unsupported case.

### 3. Boundary And Release Route

1. Run `npm run release:boundary` when the report is about capabilities, updater build gating, workflow secret scope, or child-build env scope.
2. Read [Release process](../process/release.md).
3. Use `npm run release:verify:publish` when a staged release set needs verification.
4. Use `npm run release:witness -- --ledger-path <path> --output-dir <dir>` when the handoff needs one auditable release-provenance folder.
5. Use [Release rollback drill](../process/release-rollback-drill.md) to choose the recovery path before rerunning `npm run release:publish:assets`.
6. Use `./scripts/merge-sprint-pr.sh` or an equivalent wait-first flow when practicing merge closeout.

Evidence to record:

- the JSON output from `npm run release:boundary`
- `release-publish/release-evidence-ledger.json`
- `release-publish/release-index.json`
- `release-witness/release-witness.json` when release provenance is in scope
- `release-publish/latest.json` when updater publication is in scope

### 4. Support, Issue-Kit, And Integrity Route

1. Export a support bundle when the issue needs a public-safe handoff artifact.
2. Run `npm run maintainer:issue-kit -- --support-bundle /absolute/path/to/exported.support-bundle.json --output-dir /tmp/900project-issue-kit`.
3. Keep the default issue-kit evidence set narrow unless the symptom explicitly needs more than transfer fixtures and compatibility history.
4. Treat malformed or non-support-bundle JSON as a contract failure, not as a valid public-safe handoff artifact.
5. Reusing the same output directory is allowed only because the command resets its own managed output paths before writing the new kit.
6. Run the integrity audit before debugging higher-level behavior.
7. Use the issue kit, integrity audit, compatibility matrix, and fixture catalog together before filing a repo issue.

Support routing should always answer:

- does the issue kit stay public-safe and diagnostic-only?
- does the support bundle point at the right repo-owned evidence?
- does the integrity audit show a structural blocker?
- is the report already covered by fixtures, compatibility, or release evidence?

### 5. Recovery And Durability Route

1. Run `npm run maintainer:recovery:drill`.
2. Read [Recovery and durability drill](../process/recovery-durability-drill.md).
3. Record `artifacts/recovery-drill/report.json`.
4. Use the report to separate:
   - recoverable cases that stayed inside repo-owned deterministic steps
   - blocked cases where the drill stopped before writes or before a trusted recovery claim
   - manual-intervention cases where the audit found report-only corruption
5. Run `npm run maintainer:recovery:fixtures` when the recovery route needs a contributor-safe replay pack instead of raw scenario directories.
6. Record `artifacts/recovery-incident-fixtures/report.json` when that replay pack is in scope.

Recovery routing should always answer:

- which step passed?
- which step blocked?
- which explicit repair action, if any, was used?
- does the drill point back to compatibility and integrity evidence cleanly?

### 6. Durability Stewardship Route

1. Run `npm run maintainer:durability:check`.
2. Read [Durability stewardship guide](../process/durability-stewardship.md).
3. Record the JSON report printed by the command.
4. Confirm the answer stays grounded in:
   - `artifacts/recovery-drill/report.json`
   - `artifacts/compatibility-matrix/report.json`
   - support-bundle or issue-kit evidence only when it adds public-safe context
5. Separate two questions before widening the response:
   - portable-state durability:
     - backup rotation
     - restore-verification cadence
     - `.900proj` retention
     - issue-safe recovery evidence retention
  - local machine troubleshooting:
    - disk pressure
    - temp-directory cleanup
    - placeholder checkout hydration
    - stalled local validation tooling

Durability routing should always answer:

- which repo-owned artifact proves the retention or restore claim?
- how often should that artifact be regenerated or rechecked?
- when should the maintainer stop and route the problem to local-validation or machine-state troubleshooting instead?

### 7. Validation Receipt Route

1. Run `npm run maintainer:validation:receipt -- --profile <id> --output-path <path>`.
2. Read [Validation receipts](../process/validation-receipts.md).
3. Confirm the receipt records:
   - the exact validation profile
   - the exact repo-owned commands that were actually used
   - the artifact paths or command-output proof surfaces that back the claim
   - the environment caveats that still apply
4. Treat the receipt as a local handoff artifact, not execution telemetry.
5. If the receipt would need private workspace content, raw secrets, or invented command names to feel complete, stop and fix the validation route itself instead of widening the receipt.

Receipt routing should always answer:

- can a reviewer see what was run without reconstructing it from chat?
- does the receipt point at repo-owned proof surfaces rather than vague prose?
- are environment-specific caveats explicit instead of implied?

### 8. Review Dossier Route

1. Run `npm run maintainer:review:dossier -- --validation-receipt <path> --issue-kit-dir <dir> --output-dir <dir>` when the handoff spans more than one evidence family.
2. Read [Review dossier pack](../process/review-dossier-pack.md).
3. Confirm the dossier records:
   - the validation receipt that anchors the review claim
   - exactly one primary context (`issue-kit` or `fixture-family`)
   - copied evidence entries, linked `source_workspace_relative_path` values, missing evidence, and not-included optional evidence
   - `review-dossier.json` and `review-dossier.md` as the handoff outputs
4. Treat the dossier as a public-safe composition layer over reviewed evidence, not as a new release, recovery, or product runner.
5. If the dossier would need private workspace content to explain the bug, stop and fix the public-safe evidence lane itself instead of widening the dossier.

Dossier routing should always answer:

- can a reviewer audit the claim from one folder instead of several detached artifacts?
- does every copied repo-owned entry still point back to its linked source path?
- are missing or intentionally omitted evidence families explicit instead of implied?

## Success Criteria

The rotation drill is successful only when a maintainer can:

- route an issue without private workspace leakage
- pick the right fixture or validation path
- audit whether the contributor validation sandbox still matches the current docs
- explain which artifact path is the source of truth
- explain which repo-owned command owns the artifact path and whether that artifact is synthetic, derived, or copied-and-derived
- classify whether a recovery route is deterministic, blocked, or manual-only
- answer long-lived-workspace backup, restore, and retention questions without private shell notes
- hand over one machine-readable validation receipt without inventing telemetry or hiding caveats
- assemble one public review dossier without private workspace leakage or ad hoc copying
- publish a drill-derived recovery replay pack without private workspace leakage
- choose a rollback path without inventing new release steps
- generate a public-safe issue kit from a reviewed support bundle
- interpret a support bundle and integrity audit together
- close out a sprint with PR checks and post-merge `main` CI in mind

## Notes

- `npm run maintainer:rotation:drill` is the repo-owned surface check for this drill.
- `npm run maintainer:evidence:freshness` should be rerun whenever the maintainer docs or evidence paths change.
- The drill intentionally routes through `./scripts/verify-local.sh`, `npm run maintainer:temp-hygiene`, `npm run maintainer:artifact-hygiene`, `npm run contributor:starter:check`, `npm run contributor:validation:sandbox`, `npm run maintainer:issue-kit`, `npm run maintainer:recovery:drill`, `npm run maintainer:durability:check`, `npm run maintainer:validation:receipt`, `npm run maintainer:provenance:ledger`, `npm run maintainer:review:dossier`, `npm run maintainer:recovery:fixtures`, `npm run fixtures:transfer:smoke`, `npm run compatibility:matrix:run`, `npm run release:boundary`, `npm run release:witness`, `npm run release:verify:publish`, and `./scripts/merge-sprint-pr.sh`.
- Use [Maintainer ops kit](ops-kit.md) as the symptom-first quick reference during the drill.
