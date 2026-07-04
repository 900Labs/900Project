# Sprint 70: Iframe Warning Cleanup

Sprint 70 is a standalone post-closeout maintainer follow-on. It does not reopen the ordered continuation lane after Sprint 67. The goal is to remove the remaining self-closing `iframe` warnings from the attachment-preview surfaces in `src/App.svelte` so the normal verifier and build path stop carrying old warning noise as a baseline.

## Scope

- replace the five warning-producing self-closing preview `iframe` tags in `src/App.svelte` with explicit closing tags
- keep attachment-preview and import-conflict preview behavior unchanged
- update the current-status docs, roadmap notes, maintainer continuity docs, and `LEARNINGS.md` so Sprint 70 becomes the latest standalone follow-on

## Implementation

- Replaced the remaining self-closing preview `iframe` tags in [`src/App.svelte`](../../src/App.svelte) with explicit closing tags.
- Updated the roadmap set, README, maintainer continuity docs, local-validation notes, and evidence-freshness guard so Sprint 70 is the current standalone follow-on after Sprint 69.
- Recorded the warning cleanup contract in `LEARNINGS.md` so future maintainers treat reintroduced self-closing preview warnings as regressions instead of baseline verifier noise.

## Validation

- `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json`
- `./node_modules/.bin/vite build`
- `./node_modules/.bin/vitest run src/App.test.ts src/lib/attachments.test.ts`
- `node --test scripts/maintainers/evidence-freshness.test.js`
- `npm run maintainer:evidence:freshness`
- `./scripts/verify-local.sh`
- `git diff --check`

## PR And CI Closeout

- PR: `#69` (`codex/sprint-70-iframe-warning-cleanup`)
- Local validation is the authoritative proof surface for this sprint because the preview-markup cleanup, docs continuity updates, and evidence-freshness guard all passed through `./scripts/verify-local.sh`.
- GitHub-hosted CI remained billing-blocked on PR `#69`; reviewed run `28717098966` did not start runners for `Frontend` or `Rust`, and both checks failed immediately with the account-level billing annotation: `The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings`.
- `Tauri Smoke` was skipped because the required upstream jobs never started.
- Closeout interpretation: the local validation above is the authoritative Sprint 70 proof surface; the PR CI failure is an external billing blocker, not a repo regression.

## Follow-On Notes

- The ordered continuation lane remains closed after Sprint 67. Sprint 70 is documented as a standalone maintainer-operability follow-on only.
- Future preview-surface warning cleanup should stay behavior-preserving. If the issue is only invalid markup or verifier noise, fix the markup first instead of widening preview scope or capability boundaries.
