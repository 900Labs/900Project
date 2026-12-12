# Durability Stewardship

Sprint 56 turns durability stewardship into one maintained repo contract. Run `npm run maintainer:durability:check` to keep this guide aligned with the current recovery, compatibility, support-bundle, and issue-kit evidence owners.

## Scope

This guide is about portable-state durability:

- workspace backup created through the reviewed backend flow
- exported `.900proj` bundles for portable project state and attachment durability
- repo-owned verification evidence from recovery drills, compatibility reports, and integrity-audit routing

This guide is not the local machine troubleshooting route:

- support bundles and issue kits are diagnostic artifacts only
- local machine troubleshooting belongs in [Issue triage](../maintainers/issue-triage.md)
- command-level environment troubleshooting belongs in [Local validation](local-validation.md)
- support bundles, issue kits, and recovery incident fixture packs are not portable-state backups

## Durable Surface

### Workspace backup

- The maintained backup behavior is SQLite's online backup API.
- Use the reviewed app/backend backup flow instead of copying only the SQLite database file from disk.
- Keep the backup database and its sibling `.attachments` folder together. The confirmation counts database bytes only. Restore a separate copy with the original workspace offline, open representative attachments and run the integrity audit.
- For an older encrypted workspace, preserve the pre-upgrade pair separately. Follow the [encrypted attachment upgrade guide](../architecture/backup-export-import-and-merge.md#encrypted-attachment-storage) before opening it with v0.1.2.
- Keep backup rotation tied to evidence you can still explain; a timestamp alone is not stewardship.

### `.900proj` export

- Exported `.900proj` bundles are the maintained portable-state proof for project data and attachment durability.
- The current repo boundary remains explicit: attachment durability is still proven through `.900proj` bundle export/import plus integrity-audit evidence.
- A workspace backup alone does not prove attachment durability because portable attachment recovery is exercised through `.900proj` export/import.

### Verification evidence

- `npm run maintainer:recovery:drill` owns the end-to-end recovery report at `artifacts/recovery-drill/report.json`.
- The same recovery drill owns the nested compatibility evidence at `artifacts/recovery-drill/compatibility-matrix/report.json`.
- `npm run compatibility:matrix:run` owns the schema and bundle compatibility report at `artifacts/compatibility-matrix/report.json`.
- The in-app `Run integrity audit` route owns current workspace-health evidence, with `prune_orphan_attachment_blobs` as the only explicit repair action.

## Backup Rotation Guidance

- Rotate durable artifacts as a pair: the reviewed workspace backup plus the current exported `.900proj` bundle.
- Keep the latest known-good durable set and the immediately previous known-good durable set until the newer set has fresh recovery and integrity evidence.
- Do not rotate away the previous known-good durable set until the newer set has:
  - `artifacts/compatibility-matrix/report.json` from `npm run compatibility:matrix:run` when migrations or bundle compatibility changed
  - `artifacts/recovery-drill/report.json` from `npm run maintainer:recovery:drill`
  - a clean rerun of `Run integrity audit`, or an explicit record that only `prune_orphan_attachment_blobs` changed on rerun

## Restore Verification Cadence

- After any change to workspace migrations, bundle import/export, backup flow, or attachment durability, rerun:
  - `npm run compatibility:matrix:run`
  - `npm run maintainer:recovery:drill`
- Before deleting the previous known-good durable set, confirm the current `artifacts/compatibility-matrix/report.json`, `artifacts/recovery-drill/report.json`, and the linked integrity-audit outcome still support the maintained route.
- If recovery classification becomes blocked or manual-only, stop rotation and retain the last known-good durable set plus the failing recovery evidence.

## `.900proj` Retention Guidance

- Keep each exported `.900proj` bundle that corresponds to the current known-good durable set and the immediately previous known-good durable set.
- Do not retain `.900proj` files only by timestamp; retain the bundles tied to recovery and compatibility evidence you can still justify.
- If a project state must be preserved for a recovery review, retain the matching `.900proj` bundle until the recovery classification and follow-up integrity audit are no longer needed.

## Issue-Safe Artifact Retention

- The support bundle is not a backup and it is not importable.
- `npm run maintainer:issue-kit -- --support-bundle /absolute/path/to/exported.support-bundle.json --output-dir /tmp/900project-issue-kit` is the reviewed public-safe handoff path when local machine troubleshooting needs sharable evidence.
- Keep `issue-summary.md`, `issue-reproduction-kit.json`, and `evidence/support-bundle/support-bundle.json` when the issue-kit route is used.
- Retain copied repo-owned evidence only when it belongs to the issue-safe report, including `release-publish/release-evidence-ledger.json`, `artifacts/transfer-fixtures/catalog.json`, `artifacts/performance-gates/report.json`, and `artifacts/compatibility-matrix/report.json`.
- Retain `artifacts/recovery-drill/report.json` for recovery classification context, and retain `artifacts/recovery-incident-fixtures/report.json` only when a contributor-safe replay artifact is required.
- Do not retain live workspace databases, attachment blobs, or `.900proj` bundles inside public-safe troubleshooting artifacts.

## Boundaries

- portable-state durability and local machine troubleshooting are different stewardship lanes
- No cloud backup or sync contract is implied here.
- This guide does not add new runtime power beyond the existing backup, bundle, recovery drill, compatibility matrix, support bundle, issue kit, and integrity-audit routes.

## Validation

- command contract: `npm run maintainer:durability:check`
- focused tests: `node --test scripts/maintainers/durability-stewardship.test.js`
- repo baseline: `./scripts/verify-local.sh`
