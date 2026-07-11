# Recovery Incident Fixtures

Sprint 54 adds one repo-owned maintainer command that converts an existing `artifacts/recovery-drill/` report into a deterministic, public-safe recovery incident fixture pack.

## Purpose

Use this command when maintainers or contributors need replayable recovery incident metadata without copying whole drill workspaces, SQLite files, or attachment blobs into a handoff artifact.

The fixture pack stays narrow:

- one machine-readable summary for the pack
- one machine-readable incident file per recovery-drill scenario
- repo-relative provenance pointers plus file hashes and sizes for the scenario artifacts already produced by the drill, or an explicit missing-after-repair marker when the maintained prune step intentionally removed the blob it repaired

## Command

Run from the repo root after a recovery drill has already been generated:

```bash
npm run maintainer:recovery:fixtures
```

Optional roots:

```bash
npm run maintainer:recovery:fixtures -- --root artifacts/recovery-drill-custom --output-root artifacts/recovery-incident-fixtures-custom
```

Optional explicit report path:

```bash
npm run maintainer:recovery:fixtures -- --report-path artifacts/recovery-drill/report.json
```

Defaults:

- input drill root: `artifacts/recovery-drill/`
- input report: `artifacts/recovery-drill/report.json`
- output root: `artifacts/recovery-incident-fixtures/`

## Output

The command rewrites its managed output root and emits:

- `artifacts/recovery-incident-fixtures/report.json`
- `artifacts/recovery-incident-fixtures/incidents/<scenario-id>.json`

The summary file records:

- the source recovery-drill report path and digest
- the compatibility report pointer and digest
- classification coverage for `recoverable`, `blocked`, and `manual_intervention_required`
- the incident file path for each scenario

Each incident file records:

- scenario id, title, and classification
- repo-relative pointer to the source drill report
- repo-relative pointer to the scenario root
- step-level status and sanitized detail strings
- repo-relative artifact pointers with `size_bytes` and `sha256` when the drill artifact still exists
- a `missing_after_step` marker when the current `prune_orphan_attachment_blobs` repair step intentionally removed the orphaned blob it just repaired

## Validation And Failure Modes

The command fails when:

- the selected recovery-drill root or report is missing
- the report is malformed or points outside the repo-owned drill root
- a required classification is absent from the report
- a scenario root or step artifact named by the report is missing, unless the current explicit prune repair step intentionally deleted the repaired orphan blob
- a step artifact is not a file
- scenario or step details contain absolute filesystem paths
- scenario IDs are not strict portable slugs, step IDs do not match the maintained snake_case/hyphen grammar, or scenario/step classifications disagree with the generated drill contract
- a source or output path overlaps, contains a symlink/hard-link escape, or changes identity during packaging

Those failures are intentional. Maintainers should regenerate or repair the recovery drill first instead of hand-editing the fixture pack.

## Boundaries

- Do not use this command as a backup/export replacement.
- Do not copy scenario workspaces, attachment stores, or support-bundle payloads into the fixture pack.
- Do not point the output root at, above, or inside the recovery-drill root.
- Do not widen the command to read arbitrary filesystem paths outside the repo.
- Output is bounded, privacy-scanned, built in a sibling temporary directory, and atomically replaces prior output only after validation. Each incident and the pack report carry recomputed digest inventory.

## Recommended Sequence

1. Run `npm run maintainer:recovery:drill`.
2. Verify `artifacts/recovery-drill/report.json`.
3. Run `npm run maintainer:recovery:fixtures`.
4. Attach `artifacts/recovery-incident-fixtures/report.json` and the needed per-incident JSON files when a contributor-safe recovery handoff is required.
