# Sprint 59: Public Review Dossier Pack

Sprint 59 turns the now-stable issue-kit, validation-receipt, provenance-ledger, recovery, release-witness, compatibility, and performance surfaces into one public-safe reviewer handoff folder. This is the last committed continuation sprint in the current post-polish lane.

## Scope

- add `npm run maintainer:review:dossier` backed by `scripts/maintainers/review-dossier-pack.js`
- add focused Node coverage in `scripts/maintainers/review-dossier-pack.test.js`
- publish one maintainer-facing dossier guide in `docs/process/review-dossier-pack.md`
- route the maintainer ops kit, handoff pack, issue triage guide, rotation drill, local-validation notes, and evidence-freshness guard through the dossier lane
- update the roadmap set so Sprint 59 is the active slice and the committed continuation lane ends after Sprint 59

## Artifacts

- `npm run maintainer:review:dossier`
- `docs/process/review-dossier-pack.md`
- `review-dossier.json`
- `review-dossier.md`
- continuity updates across `README.md`, maintainer docs, local-validation docs, roadmap status markers, and `LEARNINGS.md`
- expanded maintainer drift coverage for the Sprint 59 review-dossier route

## Validation

Focused validation should include:

- `node --test scripts/maintainers/review-dossier-pack.test.js`
- `npm run maintainer:evidence:freshness`
- `npm run maintainer:rotation:drill`
- `git diff --check`

Broader closeout validation should include:

- `./scripts/verify-local.sh`

Add PR and post-merge CI results here before merge closeout, including any external-state exceptions if GitHub blocks jobs before runner startup.

## Contract Delivered

This sprint stays narrow:

- the dossier is a public-safe review pack, not a generic archive or release client
- it composes existing reviewed evidence instead of inventing a second provenance or validation surface
- it records copied, linked-source, missing, and not-included evidence states explicitly
- it keeps private workspace content, attachment blobs, and secret-bearing environment state out of scope by default
- it closes the currently committed post-polish continuation lane after Sprint 59
