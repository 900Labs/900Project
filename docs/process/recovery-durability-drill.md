# Recovery And Durability Drill

Sprint 51 adds one repo-owned recovery drill that chains backup, bundle import, workspace-integrity audit, compatibility validation, and the current explicit repair boundary into one maintainer-facing report.

## Purpose

Run this drill when a maintainer needs one end-to-end answer to a recovery question:

- is the route still recoverable from repo-owned deterministic steps?
- is the route blocked before a trusted recovery claim can be made?
- did the audit land in a manual-investigation state instead of a safe repair path?

This drill is evidence-first. It does not add new runtime authority, silent auto-heal behavior, or generic filesystem recovery powers.

## Command

Run from the repo root:

```bash
npm run maintainer:recovery:drill
```

Optional custom root:

```bash
npm run maintainer:recovery:drill -- --root artifacts/recovery-drill-custom
```

Default artifact root:

- `artifacts/recovery-drill/`

Primary report:

- `artifacts/recovery-drill/report.json`
- nested compatibility report: `artifacts/recovery-drill/compatibility-matrix/report.json`

## What The Drill Covers

The drill materializes repo-owned scenarios that exercise:

1. `recoverable-roundtrip`
   - backup, export/import, and integrity verification stay inside a trusted path
2. `repairable-orphan-blob`
   - the only repair action used is `prune_orphan_attachment_blobs`
3. `blocked-newer-bundle`
   - import stops before writes because the bundle schema is newer than the supported contract
4. `manual-checksum-mismatch`
   - the integrity audit reports blocking, report-only corruption after deliberate blob damage

The report should point back to the scenario artifact paths and the compatibility evidence it generated while running.

## Interpreting Outcomes

Treat the drill report as the source of truth for classification, then route to the owning docs:

- Recoverable:
  - the repo-owned steps completed and the resulting integrity state stayed acceptable
- Blocked:
  - a deterministic step failed before the repo could claim a safe recovery path
- Manual intervention required:
  - the workspace-integrity audit found report-only corruption that the current repair boundary intentionally leaves untouched

The drill uses step-level statuses in the report so the maintainer can answer:

- which step passed?
- which step blocked?
- which repair action, if any, was used?
- which artifact path now owns the evidence for that conclusion?

If a repair action appears in the report, it should only be the current explicit boundary:

- `prune_orphan_attachment_blobs`

Anything broader than that is outside the maintained Sprint 51 contract.

## Relationship To Other Artifacts

- Use [Workspace integrity audits](workspace-integrity-audits.md) when you only need the current workspace-health classification.
- Use [Compatibility matrix](compatibility-matrix.md) when the question is about supported schema or bundle history rather than end-to-end recovery.
- Use [Support bundles](support-bundles.md) plus [Issue reproduction kits](../maintainers/issue-reproduction-kits.md) when the issue needs a public-safe handoff artifact.

The recovery drill does not replace those narrower tools. It composes them so a maintainer can explain which recovery path is still safe without inventing new authority.

## Maintainer Sequence

Recommended order:

1. Export a support bundle first if the issue may become a public report.
2. Run `npm run maintainer:recovery:drill`.
3. Record `artifacts/recovery-drill/report.json`.
4. If the drill reports a repairable case, record the exact repair action used and confirm the rerun audit changed only that repairable finding.
5. If the drill reports a blocked or manual-intervention state, stop and attach the linked integrity or compatibility artifacts instead of improvising broader cleanup.

## Boundaries

- Do not treat this drill as permission to edit workspace rows directly.
- Do not add new repair actions just to make the drill pass.
- Do not widen the shell into a generic recovery client.
- Do not skip the support-bundle or issue-kit path when public-safe handoff evidence is the real need.
