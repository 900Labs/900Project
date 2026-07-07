# Governance

900Project uses a maintainer-led, documentation-first governance model while the project prepares for public v0.1.0 releases.

## Roles

- Contributors propose changes through issues and pull requests.
- Maintainers review scope, safety, architecture fit, release risk, and documentation.
- Release maintainers operate signing, notarization, updater, and draft-release workflows.

## Decision Rules

- Product and architecture changes should preserve the offline-first, local-first, resource-conscious project direction in [README.md](README.md) and the ADRs under `docs/adr/`.
- Significant design decisions should be recorded in docs before or alongside implementation.
- Release, security, capability, recovery, and private-workspace boundaries require maintainer review before changes merge.
- Maintainers prefer small, reviewable pull requests with exact validation evidence.

## Release Authority

Only maintainers with the required repository permissions and credentials should operate public release publication, signing, notarization, updater publication, or draft GitHub release edits. Contributors can improve release docs or tests, but should stop before using maintainer-only credentials or publish paths.

## Disagreements

If contributors disagree on direction, maintainers should ask for a concise issue or ADR-style note that states the problem, options, tradeoffs, and validation impact. Maintainers make the final call when a decision affects release safety, user privacy, or project scope.
