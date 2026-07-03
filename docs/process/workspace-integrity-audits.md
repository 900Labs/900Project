# Workspace Integrity Audits

Sprint 45 adds a maintainer-facing workspace-integrity report in the app plus one explicit deterministic repair action for orphaned attachment blobs.

## Purpose

Run the audit before debugging higher-level UI behavior when you suspect local corruption, raw fixture drift, or a bad transfer/import history.

The audit is intentionally read-only except for one explicit repair action:

- `prune_orphan_attachment_blobs`

Everything else is report-only in this sprint.

## Current Entry Point

With a workspace open in the app:

1. Open the transfer panel.
2. Run `Run integrity audit`.
3. Review the grouped finding cards and evidence counts.
4. If the report surfaces `orphaned_attachment_blob`, you may run `Prune orphan attachment blobs`.
5. Rerun the audit immediately after that repair to confirm only the repairable finding changed.

## Report Shape

The current audit report includes:

- `format_version`
- `generated_at`
- `healthy`
- `total_findings`
- `blocking_finding_count`
- `repairable_finding_count`
- `findings[]`

Each finding carries:

- a stable `code`
- `level`
- `blocking`
- `repairable`
- optional `repair_action`
- a maintainer-facing `message`
- evidence rows with `subject_type`, `subject_id`, and `detail`

## Current Finding Coverage

Sprint 45 currently audits:

- live tasks that reference a missing or deleted project
- live tasks with a missing, deleted, or cross-project parent
- task hierarchy cycles
- live dependencies that reference missing, deleted, or cross-project tasks
- dependency cycles
- live attachments that reference missing, deleted, or cross-project project/task rows
- live attachments whose blobs are missing or whose bytes no longer match the stored SHA-256
- orphaned attachment blobs in the workspace store
- live time entries that reference missing or deleted tasks or projects
- timer state that references missing or deleted tasks or projects

This is a workspace-health report, not a historical `change_log` audit. Future compatibility and replay work can add more history-specific checks on top of this baseline.

## Repair Boundary

Deterministic repair in Sprint 45:

- `prune_orphan_attachment_blobs`
  - removes blob files with no live attachment row
  - does not rewrite attachment rows, tasks, projects, or history

Report-only findings in Sprint 45:

- task/project reference drift
- task hierarchy cycles
- dependency reference drift
- dependency cycles
- attachment metadata drift
- missing or checksum-mismatched live blobs
- time-entry drift
- timer/task mismatches

Do not improvise broad SQL cleanup against those report-only findings. Back up the workspace first and treat them as manual investigation or restore cases unless a later sprint adds an explicit repair contract.

## Maintainer Drill

Recommended sequence:

1. Export a support bundle if the issue may become a public report.
2. Run the workspace-integrity audit.
3. If only orphaned blobs are reported as repairable, run the prune action.
4. Rerun the audit.
5. If blocking findings remain, stop and record:
   - the finding code
   - the evidence count
   - a few representative evidence rows
   - whether the workspace was imported, fixture-generated, or user-created
6. If the question has expanded from "is this workspace healthy?" to "which recovery route is still safe end to end?", switch to [Recovery and durability drill](recovery-durability-drill.md).

That gives the next maintainer a reproducible workspace-health snapshot without pretending the app has already auto-repaired ambiguous corruption.
