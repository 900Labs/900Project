# Sprint 53: Evidence Freshness Guard

Sprint 53 starts the post-polish continuation wave by locking the maintainer evidence map, artifact names, and active-sprint status together in one repo-owned drift checker.

## Scope

- add one repo-owned checker for maintainer docs, expected artifact paths, and active continuation status
- reuse the current issue-kit and release-witness script-owned filenames instead of creating a second doc-only copy
- wire the new checker into maintainer validation and closeout docs
- move the roadmap, README, and maintainer handoff surface from Sprint 52 active state to Sprint 53 active state

## Artifacts

- `npm run maintainer:evidence:freshness` backed by `scripts/maintainers/evidence-freshness.js`
- focused Node coverage in `scripts/maintainers/evidence-freshness.test.js`
- a new maintainer guide at `docs/maintainers/evidence-freshness.md`
- continuity updates across README, roadmap, handoff, ops, rotation, and validation docs
- `LEARNINGS.md` updates for active-sprint status drift and script-owned evidence names

## Validation

Focused validation:

- `npm run maintainer:evidence:freshness`
- `node --test scripts/maintainers/evidence-freshness.test.js`

Broader closeout validation:

- `./scripts/verify-local.sh`

This sprint intentionally makes active-sprint status part of the maintainer contract. Future continuation branches should update this checker, the roadmap docs, and the next sprint note together instead of leaving Sprint 53 references behind by accident.
