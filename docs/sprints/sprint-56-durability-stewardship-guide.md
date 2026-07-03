# Sprint 56: Durability Stewardship Guide

Sprint 56 closes the committed post-v1.1 continuation lane by turning the now-stable recovery, compatibility, issue-kit, and contributor-validation evidence surface into one explicit stewardship contract for long-lived offline workspaces.

## Scope

- add `npm run maintainer:durability:check` backed by `scripts/maintainers/durability-stewardship.js`
- add focused Node coverage in `scripts/maintainers/durability-stewardship.test.js`
- publish one maintainer-facing durability stewardship guide in `docs/process/durability-stewardship.md`
- route the maintainer handoff pack, ops kit, issue triage guide, rotation drill, local-validation notes, and evidence-freshness guard through the new durability stewardship lane
- update the roadmap set so Sprint 56 is the active slice and Sprint 57 through Sprint 59 stay ordered as the candidate continuation wave

## Artifacts

- `npm run maintainer:durability:check`
- `docs/process/durability-stewardship.md`
- continuity updates across `README.md`, maintainer docs, local-validation docs, roadmap status markers, and `LEARNINGS.md`
- expanded maintainer drift coverage for the Sprint 56 stewardship route

## Validation

Focused validation passed:

- `npm run maintainer:durability:check`
- `npm run maintainer:evidence:freshness`
- `npm run maintainer:rotation:drill`
- `node --test scripts/maintainers/durability-stewardship.test.js scripts/maintainers/rotation-drill.test.js scripts/maintainers/evidence-freshness.test.js`
- `git diff --check`

Broader closeout validation passed:

- `./scripts/verify-local.sh`

Known baseline warning state during the full verifier:

- `svelte-check` and `vite build` still report the existing five self-closing `<iframe />` warnings in `src/App.svelte`. Sprint 56 did not widen or reduce that baseline; the verifier otherwise passed end to end.

PR CI external-state exception:

- PR run `28653463523` failed before any runner steps started.
- `gh pr checks 55` reported `Frontend` and `Rust` as failed in about four seconds and `Tauri Smoke` as skipped.
- `gh run view 28653463523 --json status,conclusion,name,headSha,event,jobs` showed empty `steps` arrays for `Frontend` and `Rust`, which is consistent with the jobs never actually starting.
- `gh api repos/900Labs/900Project/check-runs/84976814554/annotations` and `gh api repos/900Labs/900Project/check-runs/84976814575/annotations` both returned the same GitHub-side billing blocker:
  - `The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings`

Add post-merge `main` CI results here before merge closeout if the branch merges under the same external-state exception.

## Contract Delivered

This sprint keeps durability guidance evidence-first and local-first. It does not add cloud backup, speculative sync behavior, or new runtime authority. The maintained contract is:

- workspace backup remains a reviewed SQLite-backed durability path, not a full attachment-store snapshot
- exported `.900proj` bundles remain the portable proof for project state and attachment durability
- recovery and compatibility reports remain the maintained evidence owners for rotation and restore-verification decisions
- support bundles, issue kits, and recovery replay packs remain public-safe troubleshooting artifacts, not durable project backups
- local machine troubleshooting stays in the issue-triage and local-validation lanes instead of being mislabeled as portable-state durability
