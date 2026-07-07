# Community Contributor Starter Kit

Sprint 52 turns the post-polish maintainer surface into one contributor-safe first-change lane. This kit is for contributors who want to help without guessing which maintainer-only workflows, secrets, or private artifacts they are expected to touch.

## Purpose

Use this kit when you want to make one bounded public-safe contribution such as:

- refreshing or extending a public transfer fixture
- rerunning a repo-owned compatibility or performance check and documenting the result
- improving contributor or maintainer docs so they match the current command surface
- packaging a public-safe issue handoff after a maintainer has already exported a reviewed support bundle

This is not a release-operator guide, not a private-workspace debugging guide, and not permission to widen local authority for convenience.

## Start Here

1. Read [CONTRIBUTING](../../CONTRIBUTING.md).
2. Read the root [code of conduct](../../CODE_OF_CONDUCT.md), [governance](../../GOVERNANCE.md), [support](../../SUPPORT.md), and [security](../../SECURITY.md) entrypoints when your change touches public collaboration, support, privacy, or release readiness.
3. Read [Maintainer handoff pack](../maintainers/handoff-pack.md) for repo orientation.
4. Read this starter kit before choosing commands.
5. Read [Contributor validation sandbox](validation-sandbox.md) before choosing the exact validation profile.
6. Run the narrowest repo-owned command set that matches the change you want to make.

## Contributor-Safe Commands

Start with the smallest command set that proves your change. When you know the lane already, choose the matching validation profile in [Contributor validation sandbox](validation-sandbox.md). The exact profile matrix lives in `docs/contributors/validation-sandbox.md`.

| Need | Command | Evidence path |
| --- | --- | --- |
| Baseline repo contract | `./scripts/verify-local.sh` | command output, failing step name, local notes |
| Check the contributor validation sandbox itself | `npm run contributor:validation:sandbox` | JSON printed to stdout |
| Refresh public transfer fixtures | `npm run fixtures:transfer:refresh` | `artifacts/transfer-fixtures/` |
| Prove transfer-fixture behavior still works | `npm run fixtures:transfer:smoke` | `artifacts/transfer-fixtures/catalog.json` |
| Rerun supported workspace or bundle compatibility | `npm run compatibility:matrix:run` | `artifacts/compatibility-matrix/report.json` |
| Rerun public performance evidence | `npm run performance:gates:run` | `artifacts/performance-gates/report.json` |
| Rerun drill-derived public-safe recovery evidence | `npm run maintainer:recovery:fixtures` | `artifacts/recovery-incident-fixtures/report.json` |
| Check the contributor starter surface itself | `npm run contributor:starter:check` | JSON printed to stdout |
| Package one public-safe issue handoff after a maintainer exported a support bundle | `npm run maintainer:issue-kit -- --support-bundle <path> --output-dir <dir>` | `issue-summary.md`, `issue-reproduction-kit.json`, copied repo-owned evidence under `evidence/` |

## First Contribution Checklist

Use this checklist before you open a PR:

1. State which public-safe lane you touched:
   - fixture generation or smoke
   - compatibility evidence
   - performance evidence
   - contributor or maintainer docs
   - issue-hand-off packaging from an already reviewed support bundle
2. Record the exact command you used.
3. Record the artifact path that proves the result.
4. Update the owning docs in the same branch if the command surface or artifact contract changed.
5. Update [LEARNINGS.md](../../LEARNINGS.md) if you learned something a later contributor should not have to rediscover.
6. Run `npm run contributor:validation:sandbox`.
7. Run `npm run contributor:starter:check`.
8. Run any narrower validation profile from [Contributor validation sandbox](validation-sandbox.md) that matches your change.
9. Run `./scripts/verify-local.sh` before closeout unless the change is explicitly scoped narrower and the maintainer reviewing your work agreed on that reduced scope.

## Safe Issue Handoff Rules

If your contribution ends in an issue report or handoff:

- prefer public fixtures and repo-owned evidence before asking for private workspace data
- use `npm run maintainer:issue-kit` only when a maintainer has already exported a reviewed support bundle
- do not attach workspace databases, `.900proj` bundles, attachment blobs, or local absolute paths by default
- if the issue still needs private workspace content after the public-safe issue kit, stop and document that the current public-safe boundary was insufficient

## Stop And Ask Guardrails

Stop and ask a maintainer before proceeding if the change would require any of these:

- release credentials, signing keys, notarization inputs, or GitHub publish tokens
- live release publication, draft-release edits, or updater-manifest publication
- generic filesystem, shell, or process authority beyond the repo-owned command surface
- a real user workspace, private `.900proj` bundle, or attachment blob that is not already sanitized for public use
- a new repair action, import merge contract, or recovery power that widens runtime authority
- changing permissions, capability scope, updater gating, or workflow secret boundaries
- bypassing documented evidence paths because the repo-owned artifact felt inconvenient

If you hit one of those boundaries, record:

- the command you were trying to run
- the doc you consulted first
- the artifact or private input you were missing
- why the contributor-safe lane was not enough

Then hand that note to a maintainer instead of improvising a broader path.

## Good First Targets

Low-risk starter contributions in this repo usually look like:

- fixing a stale command or artifact path in docs after a reviewed maintainer change
- adding or refreshing a public transfer fixture through the repo-owned generator
- improving a smoke or checker test around a contributor-safe script
- tightening contributor-facing guidance when the current docs leave a stop-and-ask boundary ambiguous

## Out Of Scope

This starter kit is not the right lane for:

- release engineering
- notarization or signing work
- private workspace forensics
- ad hoc recovery against real user data
- `maintainer:recovery:drill` and release-prefixed commands
- widening Tauri capabilities or adding convenience shell powers

Those remain maintainer-only until the repo documents a narrower public-safe contract.
