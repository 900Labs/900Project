# Contributing to 900Project

900Project is intended to become an open, durable, offline-first PM tool for teams operating in connectivity-constrained environments. Contributions should preserve that mission.

## Core Expectations

- Keep the product offline-first. Do not introduce a hard dependency on cloud services for core workflows.
- Preserve local data ownership. User data should remain exportable and understandable.
- Protect sync-readiness. Entity mutations that participate in transfer/sync flows must remain auditable.
- Respect resource budgets. Avoid heavy dependencies that materially increase memory, startup time, or installer size.
- Preserve cross-platform behavior. Windows, Linux, and macOS all matter.

## Workflow

1. Start with `docs/maintainers/handoff-pack.md`, then read the relevant docs in `docs/architecture/` and `docs/adr/`.
2. If you are making a first public-safe contribution, read `docs/contributors/starter-kit.md` and `docs/contributors/validation-sandbox.md` before choosing commands.
3. Read `LEARNINGS.md` before starting work on a sprint.
4. Make small, coherent changes with tests where practical.
5. Keep behavior-level and contributor-facing documentation aligned with code changes.
6. Prefer explicit migration steps for schema changes.
7. Avoid adding product behavior that conflicts with the architectural addendum.

## Sprint Branch Policy

All sprint work follows a branch-first workflow:

1. Create a new branch named `codex/sprint-<number>-<slug>` from `main`.
2. Do the sprint work only on that branch.
3. Update relevant documentation during the sprint and add new docs where handoff clarity requires it.
4. Re-read `LEARNINGS.md` before closing the sprint, then append new learnings and gotchas from the sprint.
5. Run the required validation checks before committing. The baseline local closeout command is `./scripts/verify-local.sh`.
6. Commit with a human-readable message.
7. Push the branch, squash merge into `main`, and delete the sprint branch.
8. If an execution environment behaves differently from a normal terminal, record the difference in the sprint notes and `LEARNINGS.md` instead of letting the mismatch stay tribal knowledge.

The project should always be understandable to incoming community maintainers without tribal knowledge.

## Public Collaboration Basics

- License: Apache-2.0. See `LICENSE` and `NOTICE`.
- Code of conduct: `CODE_OF_CONDUCT.md`.
- Governance and maintainer decision rules: `GOVERNANCE.md`.
- Support routing: `SUPPORT.md`.
- Security reports: `SECURITY.md`.

Use synthetic examples. Before pushing commits or creating or updating a public issue or pull request, review the diff, commit messages, author and committer metadata, post text, screenshots, logs and other attachments. Exclude secrets, personal details, machine names, local paths, private workspaces, project bundles and attachment data. Use a public-safe Git identity. If a report is security-sensitive or privacy-sensitive, stop and follow `SECURITY.md`.

## Repository Standards

- JavaScript package manager: `pnpm`.
- Rust toolchain: stable.
- Frontend stack: Svelte 5.
- Desktop shell: Tauri v2.
- Database layer: SQLite with SQLCipher support.
- Baseline sprint verification command: `./scripts/verify-local.sh`
- Maintainer handoff pack: `docs/maintainers/handoff-pack.md`
- Issue triage guide: `docs/maintainers/issue-triage.md`
- Local validation notes: `docs/process/local-validation.md`
- Release workflow notes: `docs/process/release.md`
- Community contributor lane: `docs/contributors/starter-kit.md`
- Contributor-safe validation profile: `docs/contributors/validation-sandbox.md`

## Architectural Guardrails

- Queryable fields belong in explicit columns.
- `metadata` JSON is for non-queryable extensions only.
- PDF export must remain Rust-driven for cross-platform parity.
- Windows packaging must preserve the dual-installer strategy.
- Local-only tables must stay local-only.
- Sync-participating tables must preserve versioning and mutation history behavior.

## Pull Requests

PRs should clearly state:

- What user behavior changed.
- Whether schema, export/import, or sync contracts changed.
- Whether any platform-specific behavior changed.
- What tests were run.
- What documentation was updated.
- What new learnings were added to `LEARNINGS.md`.

## Issues

When filing or fixing an issue, note whether it affects:

- Offline behavior
- Export/import
- Encryption/workspace lifecycle
- Performance budgets
- Windows/Linux/macOS parity
- Localization or RTL support

Start issue routing from `docs/maintainers/issue-triage.md` so evidence collection stays aligned with repo-owned fixtures, scripts, and release artifacts.

## Stop And Ask First

Contributors should stop and ask a maintainer before touching:

- signing, notarization, publish, or release-secret workflows
- release-prefixed commands when the change is otherwise contributor-safe
- `maintainer:recovery:drill` or other recovery routes that move beyond replaying public-safe drill artifacts
- generic filesystem or shell authority beyond repo-owned commands
- private user workspaces, private `.900proj` bundles, or attachment blobs
- runtime capability scope, updater gating, or workflow secret boundaries
- new repair actions or recovery powers that widen the local trust surface

Use `docs/contributors/starter-kit.md` plus `npm run contributor:validation:sandbox` from `docs/contributors/validation-sandbox.md` as the contributor-safe boundary before assuming a broader path is acceptable.

## Current Maintenance Note

The repo is in post-polish public-release preparation for `v0.1.0`, not bootstrap. Favor reproducible maintainer handoff, explicit evidence paths, public-safe issue routing, and documented operational boundaries over adding convenience behavior that widens the architecture or trust surface.
