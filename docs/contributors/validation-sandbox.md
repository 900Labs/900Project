# Contributor Validation Sandbox

Sprint 55 adds one exact contributor-safe validation lane on top of the starter kit. Use this document when you already know your change is public-safe and you need the smallest command set that proves it.

## Purpose

This sandbox keeps contributor validation narrow and reviewable:

- docs and command-surface drift checks stay machine-readable
- fixture refreshes stay tied to repo-owned generators and smoke paths
- evidence reruns stay limited to public-safe reports and replay packs
- maintainer-only release, recovery-drill, signing, notarization, and publish-state tooling stay out of scope

Start with [Community contributor starter kit](starter-kit.md) for repo orientation and stop-and-ask rules. Use this document to choose the exact validation profile after you know which public-safe lane you are in.

## Validation Profiles

| Change shape | Exact commands | Evidence to attach | Stop and ask when |
| --- | --- | --- | --- |
| Docs or command-surface drift only | `npm run contributor:validation:sandbox` then `npm run contributor:starter:check` | JSON printed to stdout from both commands | the docs change would widen command scope, artifact scope, or maintainer-only authority |
| Public fixture refresh or smoke update | `npm run contributor:validation:sandbox`, `npm run fixtures:transfer:refresh`, `npm run fixtures:transfer:smoke` | `artifacts/transfer-fixtures/catalog.json` plus the exact fixture case touched | the fixture needs a private workspace, private `.900proj` bundle, or attachment blob |
| Public-safe evidence rerun | `npm run contributor:validation:sandbox`, `npm run compatibility:matrix:run`, `npm run performance:gates:run`, `npm run maintainer:recovery:fixtures` | `artifacts/compatibility-matrix/report.json`, `artifacts/performance-gates/report.json`, `artifacts/recovery-incident-fixtures/report.json` | the report requires `maintainer:recovery:drill`, support-bundle export, or any release/publish/signing path |
| Broad repo closeout for a bounded change | `./scripts/verify-local.sh` | command output and the failing step name, if any | you are about to skip the baseline verifier for a non-trivial change without maintainer agreement |

## Exact Boundaries

These commands are inside the contributor validation sandbox:

- `npm run contributor:validation:sandbox`
- `npm run contributor:starter:check`
- `npm run fixtures:transfer:refresh`
- `npm run fixtures:transfer:smoke`
- `npm run compatibility:matrix:run`
- `npm run performance:gates:run`
- `npm run maintainer:recovery:fixtures`
- `./scripts/verify-local.sh`

These paths are outside the sandbox and remain maintainer-only:

- `npm run maintainer:temp-hygiene`
- `npm run maintainer:artifact-hygiene`
- `npm run maintainer:recovery:drill`
- support-bundle export from a real workspace unless a maintainer already reviewed the need
- release-prefixed commands such as `npm run release:boundary`, `npm run release:witness`, `npm run release:verify:publish`, and `npm run release:publish:assets`
- signing, notarization, updater publication, or draft-release edits
- capability, secret-boundary, or workflow-permission changes

## Evidence Rules

- Prefer machine-readable output over screenshots or chat summaries.
- Record the exact command you ran.
- Record the artifact path that proves the result.
- If the change is docs-only, attach the JSON output from `npm run contributor:validation:sandbox` and `npm run contributor:starter:check`.
- If the change reruns public evidence, point back to the owning generated report instead of copying private workspace content into the PR.

## Closeout

Before you open a PR:

1. Re-read [Community contributor starter kit](starter-kit.md) if the change drifted toward a stop-and-ask boundary.
2. Run the narrowest validation profile that matches the change.
3. Update the owning docs in the same branch when the command surface or artifact path changed.
4. Update [LEARNINGS.md](../../LEARNINGS.md) if you learned something the next contributor should not rediscover.
5. If the change grew beyond this sandbox, stop and hand it back to a maintainer instead of improvising a broader path.
