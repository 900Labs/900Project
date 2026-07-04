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

## Follow-On Notes

- The ordered continuation lane remains closed after Sprint 67. Sprint 70 is documented as a standalone maintainer-operability follow-on only.
- Future preview-surface warning cleanup should stay behavior-preserving. If the issue is only invalid markup or verifier noise, fix the markup first instead of widening preview scope or capability boundaries.
