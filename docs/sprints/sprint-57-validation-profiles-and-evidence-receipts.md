# Sprint 57: Validation Profiles And Evidence Receipts

Sprint 57 turns the current contributor and maintainer validation surface into one machine-readable handoff contract so reviewers can see exactly what was run, what artifact proved it, and what environment caveat applied without reconstructing the answer from chat, CI, or oral history.

## Scope

- add `npm run maintainer:validation:receipt` backed by `scripts/maintainers/validation-receipts.js`
- add one shared validation-profile catalog in `scripts/validation-profiles.js` so contributor and maintainer handoff surfaces stay aligned
- add focused Node coverage in `scripts/maintainers/validation-receipts.test.js`
- publish one maintainer-facing validation-receipts guide in `docs/process/validation-receipts.md`
- route the maintainer handoff pack, ops kit, issue triage guide, rotation drill, local-validation notes, and evidence-freshness guard through the new validation-receipt lane
- update the roadmap set so Sprint 57 is the active slice and Sprint 58 through Sprint 59 remain the ordered continuation wave
- tighten the continuation docs so Sprint 58 and Sprint 59 already name their concrete artifact families, dossier inputs, and packaging boundaries before implementation starts

## Artifacts

- `npm run maintainer:validation:receipt`
- `scripts/validation-profiles.js`
- `docs/process/validation-receipts.md`
- continuity updates across `README.md`, maintainer docs, local-validation docs, roadmap status markers, and `LEARNINGS.md`
- continuation-plan updates that spell out the first concrete Sprint 58 artifact families and Sprint 59 dossier evidence surface
- expanded maintainer drift coverage for the Sprint 57 validation-receipt route

## Validation

Focused validation passed:

- `npm run maintainer:validation:receipt -- --profile closeout --caveat codex-local-node-stall --output-path /tmp/900project-validation-receipt-closeout.json`
- `node --test scripts/maintainers/validation-receipts.test.js scripts/maintainers/evidence-freshness.test.js scripts/maintainers/rotation-drill.test.js scripts/contributors/validation-sandbox.test.js`
- `npm run maintainer:evidence:freshness`
- `npm run maintainer:rotation:drill`
- `git diff --check`

Broader closeout validation should include:

- `./scripts/verify-local.sh`
  - passed with the existing five self-closing `<iframe />` Svelte warnings in `src/App.svelte`
- `npm run maintainer:validation:receipt -- --profile closeout --output-path artifacts/validation-receipts/closeout.json`
  - add `--caveat ci-billing-blocked` if GitHub Actions fails before runner startup for billing reasons and the merge handoff must rely on local proof surfaces

Add PR and post-merge CI results here before merge closeout, including any external-state exceptions if GitHub blocks jobs before runner startup.

## Contract Delivered

This sprint stays narrow:

- the receipt is a local machine-readable record, not execution telemetry
- it reuses the existing repo-owned validation command surface instead of replacing it
- it adds one shared `scripts/validation-profiles.js` catalog so contributor and maintainer handoff surfaces do not drift independently
- it keeps the canonical merge-closeout checklist current through the Sprint 56 durability lane and the Sprint 57 closeout-receipt lane
- it should make reviewer handoff clearer before fixture provenance and public dossier work build on top
- it must not widen maintainer authority, artifact scope, or filesystem power just to make handoff packaging more convenient
