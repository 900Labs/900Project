# Sprint 49: Issue Reproduction Kits

## Summary

Sprint 49 turns the support-bundle and maintainer-evidence work into one public-safe issue handoff path. The repo now has one maintainer-facing command that packages a reviewed support bundle plus selected repo-owned evidence into a deterministic folder suitable for public bug intake.

## What Changed

- Added the Sprint 49 maintainer command:
  - `npm run maintainer:issue-kit -- --support-bundle /path/to/exported.support-bundle.json --output-dir /path/to/issue-kit`
- Kept the copied support-bundle filename fixed at `evidence/support-bundle/support-bundle.json` so maintainer-local filenames do not leak into issues.
- Narrowed the default copied evidence set to:
  - `transfer-fixtures`
  - `compatibility`
- Added explicit opt-in categories for:
  - `performance`
  - `release-evidence`
- Added machine-readable and human-readable reporting for:
  - copied requested evidence
  - missing requested evidence
  - intentionally not-requested evidence categories
- Integrated the issue-kit command into maintainer routing, the rotation drill, local validation docs, the support-bundle process doc, and the public bug template.
- Promoted the additional-scope lane into an execution-ready plan instead of leaving it as candidate-only prose.

## Public-Safe Contract

- The issue kit does not widen the Sprint 44 support-bundle contract into a generic archive format.
- The issue kit does not copy workspace rows, attachment blobs, `.900proj` bundles, raw command logs, secrets, or absolute local paths.
- Missing requested repo-owned evidence is always called out explicitly in both the machine-readable and human-readable outputs.
- If the support bundle and current checkout disagree about evidence availability, the kit records that mismatch instead of hiding it.

## Validation

- `node --test scripts/maintainers/issue-reproduction-kit.test.js`
- `node --test scripts/maintainers/rotation-drill.test.js`
- `npm run test:maintainers`
- `npm run maintainer:rotation:drill`
- PR CI run `28640644452`
  - `Frontend` and `Rust` did not start because GitHub reported: "The job was not started because recent account payments have failed or your spending limit needs to be increased."
  - `Tauri Smoke` was skipped for the same external-state reason.
