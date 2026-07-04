# Sprint 71: Duplicate Copy Hygiene

Sprint 71 is a standalone post-closeout maintainer follow-on. It does not reopen the ordered continuation lane after Sprint 67. The goal is to give maintainers one repo-owned path for detecting and cleaning suspicious untracked duplicate-copy files such as `* 2.*` and `* 3.*` that shadow tracked repo content.

## Scope

- add one repo-owned `npm run maintainer:duplicate-copy-hygiene` command with report mode plus bounded delete modes
- classify suspicious duplicate copies as `identical` or `divergent` against the tracked canonical file
- keep automatic deletion conservative by deleting only identical copies unless a maintainer explicitly opts into reviewed divergent deletion
- update the current-status docs, maintainer routing docs, local-validation notes, and `LEARNINGS.md` so Sprint 71 becomes the latest standalone follow-on

## Implementation

- Added [duplicate copy hygiene process notes](../process/duplicate-copy-hygiene.md) plus a new maintainer command backed by [`scripts/maintainers/duplicate-copy-hygiene.js`](../../scripts/maintainers/duplicate-copy-hygiene.js).
- Added focused Node coverage in [`scripts/maintainers/duplicate-copy-hygiene.test.js`](../../scripts/maintainers/duplicate-copy-hygiene.test.js).
- Updated `./scripts/verify-local.sh` so the baseline verifier now fails when suspicious duplicate-copy files still shadow tracked repo content.
- Routed the new cleanup path through the README, roadmap set, maintainer continuity docs, local-validation notes, issue-triage guide, and evidence-freshness guard.
- Used the new reviewed delete path to remove four stale duplicate-copy shadows from the live checkout after classifying two as identical and two as divergent stale snapshots of already-tracked Sprint 69 files.

## Validation

- `node --test scripts/maintainers/duplicate-copy-hygiene.test.js`
- `npm run maintainer:duplicate-copy-hygiene`
- `node --test scripts/maintainers/evidence-freshness.test.js`
- `npm run maintainer:evidence:freshness`
- `./scripts/verify-local.sh`
- `git diff --check`

## PR And CI Closeout

- PR: `#70` (`codex/sprint-71-duplicate-copy-hygiene`)
- Local validation is the authoritative proof surface for this sprint because the new duplicate-copy route, docs continuity updates, evidence-freshness guard, and baseline verifier all passed locally after the reviewed cleanup.
- GitHub-hosted CI remained billing-blocked on PR `#70`; reviewed run `28717643380` did not start runners for `Frontend` or `Rust`, and both checks failed immediately with the account-level billing annotation: `The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings`.
- `Tauri Smoke` was skipped because the required upstream jobs never started.
- Closeout interpretation: the local validation above is the authoritative Sprint 71 proof surface; the PR CI failure is an external billing blocker, not a repo regression.

## Follow-On Notes

- The ordered continuation lane remains closed after Sprint 67. Sprint 71 is documented as a standalone maintainer-operability follow-on only.
- Future duplicate-copy cleanup should stay review-first. Compare divergent copies before deletion instead of widening this route into generic source-tree cleanup.
