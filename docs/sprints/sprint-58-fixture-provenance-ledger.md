# Sprint 58: Fixture Provenance Ledger

Sprint 58 turns the repo-owned public fixture and generated evidence surface into one machine-readable ownership map so contributors and maintainers can see which command owns a public-safe artifact, how to refresh it, and when to replace it without guessing from chat, CI, or stale folders.

## Scope

- add `npm run maintainer:provenance:ledger` backed by `scripts/maintainers/fixture-provenance-ledger.js`
- add one shared family catalog in `scripts/fixture-provenance-families.js`
- add focused Node coverage in `scripts/maintainers/fixture-provenance-ledger.test.js`
- publish one maintainer-facing fixture-provenance guide in `docs/process/fixture-provenance-ledger.md`
- route the maintainer ops kit, handoff pack, issue triage guide, rotation drill, local-validation notes, and evidence-freshness guard through the new provenance-ledger lane
- update the roadmap set so Sprint 58 is the active slice and Sprint 59 remains the ordered continuation tail

## Artifacts

- `npm run maintainer:provenance:ledger`
- `scripts/fixture-provenance-families.js`
- `docs/process/fixture-provenance-ledger.md`
- continuity updates across `README.md`, maintainer docs, local-validation docs, roadmap status markers, and `LEARNINGS.md`
- expanded maintainer drift coverage for the Sprint 58 provenance-ledger route

## Validation

Focused validation should include:

- `npm run maintainer:provenance:ledger`
- `npm run maintainer:evidence:freshness`
- `node --test scripts/maintainers/fixture-provenance-ledger.test.js scripts/maintainers/evidence-freshness.test.js scripts/maintainers/rotation-drill.test.js`
- `git diff --check`

Broader closeout validation should include:

- `./scripts/verify-local.sh`
  - passes with the existing five self-closing `<iframe />` Svelte warnings in `src/App.svelte`

Validation completed on the healthy clone with:

- `node --test scripts/maintainers/fixture-provenance-ledger.test.js scripts/maintainers/evidence-freshness.test.js scripts/maintainers/rotation-drill.test.js`
- `npm run maintainer:provenance:ledger`
- `npm run maintainer:evidence:freshness`
- `npm run maintainer:rotation:drill`
- `git diff --check`
- `CARGO_TARGET_DIR=/private/tmp/900project-sprint58-cargo ./scripts/verify-local.sh`

One local environment caveat showed up during closeout:

- the first default `./scripts/verify-local.sh` attempt failed because `${TMPDIR}/900project-verify-*` Cargo targets had accumulated and the temp volume ran out of space during the Rust test phase
- rerunning after cleaning the stale verifier target dirs and pinning `CARGO_TARGET_DIR=/private/tmp/900project-sprint58-cargo` passed cleanly

Add PR and post-merge CI results here before merge closeout, including any external-state exceptions if GitHub blocks jobs before runner startup.

## Contract Delivered

This sprint stays narrow:

- the ledger is a repo-owned ownership map, not a generic artifact browser
- it reuses one shared family catalog so later dossier work does not fork another copy of artifact ownership
- it records missing artifacts explicitly instead of backfilling them from private machine state
- it should make Sprint 59 dossier composition narrower because the allowed evidence families are already named and classified
- it must not widen maintainer authority, release scope, or filesystem power just to make evidence lookup feel convenient
