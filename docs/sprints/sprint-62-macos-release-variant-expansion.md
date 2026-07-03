# Sprint 62: macOS Release Variant Expansion

Sprint 62 keeps the post-polish lane inside the release surface and makes the extra macOS artifact family explicit. The goal is not to widen product runtime behavior. The goal is to add one reviewed Intel macOS release lane, keep publish verification and witness packaging truthful, and preserve the same secret-boundary rules while both maintained Darwin updater targets exist.

## Scope

- keep `Remaining ordered continuation after Sprint 62: Sprint 63 through Sprint 66` explicit across the roadmap set and sprint note
- add an explicit `macos-intel` release variant on `macos-13` beside the existing Apple Silicon `macos` lane on `macos-15`
- update `latest.json` generation so both maintained Darwin updater targets remain present when updater signing is enabled
- update staged fixture generation, publish verification, release witness expectations, and release boundary checks so the extra macOS lane is auditable from repo-owned artifacts
- update `docs/process/release.md`, maintainer continuity docs, roadmap status docs, local-validation notes, and `LEARNINGS.md` so community maintainers inherit the reviewed variant contract instead of a runner-specific assumption

## Artifacts

- `.github/workflows/release.yml`
- `package.json`
- `scripts/release/release-artifacts.js`
- `scripts/release/release-artifacts.test.js`
- `scripts/release/release-test-fixtures.js`
- `scripts/release/release-verification.js`
- `scripts/release/release-verification.test.js`
- `scripts/release/release-evidence-ledger.test.js`
- `scripts/release/release-publish-assets.test.js`
- `scripts/release/release-witness-pack.test.js`
- `scripts/release/release-boundary-regressions.js`
- `scripts/release/release-boundary-regressions.test.js`
- `docs/process/release.md`
- `docs/process/release-boundary-regressions.md`
- `README.md`
- `docs/roadmaps/post-v1.1-polish.md`
- `docs/roadmaps/post-v1.1-execution-plan.md`
- `docs/roadmaps/post-v1.1-implementation-map.md`
- `docs/roadmaps/post-v1.1-additional-scope-plan.md`
- `docs/maintainers/handoff-pack.md`
- `docs/maintainers/ops-kit.md`
- `docs/process/local-validation.md`
- `scripts/maintainers/evidence-freshness.js`
- `scripts/maintainers/evidence-freshness.test.js`
- `LEARNINGS.md`

## Validation

Focused validation should include:

- `node --test scripts/release/release-artifacts.test.js scripts/release/release-verification.test.js scripts/release/release-evidence-ledger.test.js scripts/release/release-publish-assets.test.js scripts/release/release-boundary-regressions.test.js scripts/release/release-witness-pack.test.js`
- `npm run release:boundary`
- `node --test scripts/maintainers/evidence-freshness.test.js`
- `npm run maintainer:evidence:freshness`
- `git diff --check`

Validation completed on the healthy clone with:

- `node --test scripts/release/release-artifacts.test.js scripts/release/release-verification.test.js scripts/release/release-evidence-ledger.test.js scripts/release/release-publish-assets.test.js scripts/release/release-boundary-regressions.test.js scripts/release/release-witness-pack.test.js`
- `npm run --silent release:boundary`
- `node --test scripts/maintainers/evidence-freshness.test.js`
- `npm run --silent maintainer:evidence:freshness`
- `git diff --check`

## PR And CI Closeout

- PR: `#61` (`codex/sprint-62-macos-release-variant-expansion`)
- Commit: `55661002b1da08d929f196b1fdba7663221278cd`
- GitHub Actions run: `28664087109`
- Check-run IDs:
  - `Frontend`: `85011431553`
  - `Rust`: `85011431558`
  - `Tauri Smoke`: `85011443714` (`skipped`)
- CI result:
  - local validation passed
  - GitHub-hosted CI failed before any runner steps started with the account-level billing annotation: `The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings.`

## Contract Delivered

This sprint stays narrow:

- it does not add new product runtime permissions or network assumptions
- it adds one explicit Intel macOS release lane and keeps the Apple Silicon lane unchanged
- it keeps publish verification, release witness packaging, and workflow boundary checks aligned with both maintained Darwin updater targets
- it updates the active continuation lane from Sprint 61 to Sprint 62 in repo docs and the drift guard so the release contract remains self-explanatory for the next maintainer
