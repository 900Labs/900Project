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
- `npm run contributor:starter:check`
- `node --test scripts/contributors/starter-kit.test.js`

Broader closeout validation:

- `npm run test:maintainers`
- `npm test`
- `./scripts/verify-local.sh`
- `git diff --check`

PR CI external-state exception:

- PR run `28648099828` failed before any runner steps started.
- `gh run view 28648099828 --json status,conclusion,name,headSha,event,jobs` showed empty `steps` arrays for `Frontend` and `Rust`, plus skipped `Tauri Smoke`.
- `gh api repos/900Labs/900Project/check-runs/84959400429/annotations` and `gh api repos/900Labs/900Project/check-runs/84959400453/annotations` both returned the same GitHub-side billing blocker:
  - `The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings`
- After the follow-up validation-note commit, PR run `28648175516` for head `c03984c7a0a4651389c7c761de4cd82f139535df` failed the same way before any runner steps started.
- `gh api repos/900Labs/900Project/check-runs/84959633757/annotations` and `gh api repos/900Labs/900Project/check-runs/84959633813/annotations` returned the same billing-block message for the final PR head.

This sprint intentionally makes active-sprint status part of the maintainer contract. Future continuation branches should update this checker, the roadmap docs, and the next sprint note together instead of leaving Sprint 53 references behind by accident.
