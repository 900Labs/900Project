# Sprint 50: Release Witness and Provenance Pack

## Summary

Sprint 50 turns the release-evidence ledger, publish verification, updater metadata, and boundary-regression work into one maintainer-facing witness pack. The repo now has one release-provenance command that packages copied local evidence, derived release facts, and optional supplied GitHub release state into one auditable folder.

## What Changed

- Added the Sprint 50 release command:
  - `npm run release:witness -- --ledger-path release-publish/release-evidence-ledger.json --output-dir release-witness`
- Added optional `--github-release-snapshot /path/to/github-release-snapshot.json` support so maintainers can compare a reviewed external release snapshot against the verified local publish directory without making live network requests.
- Copied or derived these witness inputs into one machine-readable `release-witness.json`:
  - `release-evidence-ledger.json`
  - per-variant staged `release-manifest.json` files referenced by the ledger
  - `release-index.json`
  - optional `latest.json`
  - a derived `release-boundary-regressions.json`
  - local publish inventory, manifest deltas, and updater provenance facts
- Added release-witness guardrails:
  - output directories inside `release-publish/` are rejected
  - reruns clear only managed witness outputs so stale optional evidence does not survive
  - workspace-relative inputs are resolved against the reviewed workspace root and refused if they escape it
- Extended the maintainer continuity surface:
  - release process docs now route release provenance through the witness pack
  - the maintainer handoff pack, ops kit, rotation drill, local-validation notes, and issue-triage guide all reference the new release witness path
  - the post-v1.1 roadmap and additional-scope docs now treat Sprint 50 through Sprint 52 as a committed continuation lane instead of loose candidates

## Public-Safe Contract

- The witness pack is release provenance, not a backup, not a generic archive, and not an issue kit.
- The witness pack does not copy secrets, environment-variable dumps, workflow credentials, or generic local filesystem state.
- Optional GitHub release state is copied only from a supplied JSON snapshot. The command does not fetch live network state on its own.
- Missing or not-applicable local evidence is recorded explicitly instead of being inferred from maintainer memory.

## Validation

- `node --test scripts/release/release-witness-pack.test.js`
- `npm run test:release`
- `./node_modules/.bin/eslint scripts/release/release-witness-pack.js scripts/release/release-witness-pack.test.js`
- `node --test scripts/maintainers/rotation-drill.test.js`
- `npm run test:maintainers`
- `./scripts/verify-local.sh`
- PR CI run `28642636670`
  - `Frontend` and `Rust` did not start because GitHub reported: "The job was not started because recent account payments have failed or your spending limit needs to be increased."
  - `Tauri Smoke` was skipped for the same external-state reason.
