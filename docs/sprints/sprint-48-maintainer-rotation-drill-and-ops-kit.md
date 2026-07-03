# Sprint 48: Maintainer Rotation Drill and Ops Kit

## Goal

Close the committed post-polish lane by turning the current maintainer surface into one repo-only drill plus one symptom-first ops kit, so a fresh maintainer can operate the repo from repo docs and scripts alone.

## Delivered

- Added the Sprint 48 maintainer drill command:
  - `npm run maintainer:rotation:drill`
  - implementation: `scripts/maintainers/rotation-drill.js`
- Added focused maintainer drill tests:
  - `scripts/maintainers/rotation-drill.test.js`
- Added maintainer-facing docs:
  - `docs/maintainers/ops-kit.md`
  - `docs/maintainers/rotation-drill.md`
- Updated the handoff pack so the new docs are part of the maintained maintainer route.
- Updated roadmap and README pointers so Sprint 48 is the active slice and the candidate lane after Sprint 48 is explicit.

## What The Drill Proves

- the maintainer command surface still includes the required baseline, fixture, compatibility, performance, boundary, release, and merge-closeout entrypoints
- the maintainer docs still point at issue intake, validation entrypoints, release evidence lookup, rollback choice, and support interpretation
- the scenario catalog still routes through repo-owned commands, docs, and evidence paths instead of private chat context

## Exact Command

```bash
npm run maintainer:rotation:drill
```

The command prints one machine-readable JSON report to stdout on both success and failure with:

- top-level `status`
- per-check entries under `checks`
- the audited maintainer surface under `checkedFiles`

## Validation

- Passed: `node --test scripts/maintainers/rotation-drill.test.js`
- Passed: `npm run maintainer:rotation:drill`
- Passed: `git diff --check`
- Reached successfully inside `./scripts/verify-local.sh`: `svelte-check` with 0 errors and the pre-existing self-closing `iframe` warnings in `src/App.svelte`, frontend lint, frontend vitest, maintainer/release Node suites, Vite build, and `cargo check`
- Blocked by machine disk pressure (`ENOSPC`) inside `./scripts/verify-local.sh`: `cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml`

## Follow-on Notes

- Sprint 48 is the last committed slice in the current post-polish lane.
- Future work should branch from the candidate lane in `docs/roadmaps/post-v1.1-additional-scope-plan.md`, not from new one-off maintainer rituals.
