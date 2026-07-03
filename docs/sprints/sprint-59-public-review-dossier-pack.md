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
- `npm run maintainer:review:dossier -- --validation-receipt artifacts/validation-receipts/closeout.json --provenance-ledger artifacts/fixture-provenance-ledger/report.json --fixture-family compatibility-matrix --output-dir artifacts/review-dossier`
- `npm run maintainer:evidence:freshness`
- `npm run maintainer:rotation:drill`
- `git diff --check`

Broader closeout validation should include:

- `./scripts/verify-local.sh`
  - passes with the existing five self-closing `<iframe />` Svelte warnings in `src/App.svelte`

Validation completed on the healthy clone with:

- `node --test scripts/maintainers/review-dossier-pack.test.js scripts/maintainers/evidence-freshness.test.js scripts/maintainers/rotation-drill.test.js`
- `npm run --silent maintainer:evidence:freshness`
- `npm run --silent maintainer:rotation:drill`
- `npm run --silent maintainer:validation:receipt -- --profile closeout --output-path artifacts/validation-receipts/closeout.json`
- `npm run --silent maintainer:provenance:ledger`
- `npm run --silent maintainer:review:dossier -- --validation-receipt artifacts/validation-receipts/closeout.json --provenance-ledger artifacts/fixture-provenance-ledger/report.json --fixture-family compatibility-matrix --output-dir artifacts/review-dossier`
- `CARGO_TARGET_DIR=/private/tmp/900project-sprint59-cargo ./scripts/verify-local.sh`
- `git diff --check`

Post-review follow-up:

- fixed `linked_source_path_count` so it counts only copied repo-owned entries with a linked `source_workspace_relative_path`, not missing evidence rows
- reran:
  - `node --test scripts/maintainers/review-dossier-pack.test.js scripts/maintainers/evidence-freshness.test.js scripts/maintainers/rotation-drill.test.js`
  - `npm run --silent maintainer:review:dossier -- --validation-receipt artifacts/validation-receipts/closeout.json --provenance-ledger artifacts/fixture-provenance-ledger/report.json --fixture-family compatibility-matrix --output-dir artifacts/review-dossier`

PR and CI closeout:

- PR: `#58` (`codex/sprint-59-public-review-dossier-pack`)
- local branch commits:
  - `47671c53a331d94ab041cf780df9f9577a84d575` `Sprint 59: add public review dossier pack`
  - `8c1330a1450e64cfc9a540882014235eaa96d99e` `Document Sprint 59 validation closeout`
  - `f58b4ab8a6e26b39b9f7665f4c3bf4d8f94ec57f` `Fix Sprint 59 linked source-path accounting`
  - `9e346fe5e8cc18edc595bb40e60ad8df5701a4a6` `Document Sprint 59 review follow-up`
- PR run: `28659926832`
  - superseded by later pushes after closeout documentation and review-follow-up commits
- latest PR run: `28660376662`
  - `Rust` failed in about 3 seconds before runner startup
  - `Frontend` failed in about 4 seconds before runner startup
  - `Tauri Smoke` was skipped
  - GitHub annotation on both failed checks: `The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings`
- closeout interpretation: local validation is the authoritative Sprint 59 proof surface; the PR CI failure is the same external-state billing blocker already seen on earlier continuation sprints, not a repo regression

## Contract Delivered

This sprint stays narrow:

- the dossier is a public-safe review pack, not a generic archive or release client
- it composes existing reviewed evidence instead of inventing a second provenance or validation surface
- it records copied, linked-source, missing, and not-included evidence states explicitly
- it keeps private workspace content, attachment blobs, and secret-bearing environment state out of scope by default
- it closes the currently committed post-polish continuation lane after Sprint 59
