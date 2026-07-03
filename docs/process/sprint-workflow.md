# Sprint Workflow

This repo uses a strict sprint branch workflow so community maintainers can understand the project state without relying on chat history or private context.

When it exists for the current repo state, start with the maintainer handoff pack at `docs/maintainers/handoff-pack.md` before diving into individual architecture, process, or sprint docs.

## Required Flow

1. Start from `main`.
2. Read `LEARNINGS.md` and the relevant docs for the area you are about to change.
3. Create a new branch named `codex/sprint-<number>-<slug>`.
4. Implement the sprint on that branch only.
5. Update the relevant documentation during the sprint.
6. Run the required checks before closing the sprint. The baseline command is `./scripts/verify-local.sh`.
7. Add new learnings, mistakes, and gotchas to `LEARNINGS.md`.
8. Commit with a human-readable message.
9. Push the branch.
10. Open or update the pull request to `main`. Routine sprint CI now runs on that PR rather than on the raw sprint-branch push.
11. Use `./scripts/merge-sprint-pr.sh <pr-number>` or an equivalent manual wait-first flow so the PR is merged only after checks are green.
12. Confirm the post-merge `main` CI run is healthy. The merge-guard script already waits for the matching `main` run by merge commit SHA.
13. Delete the sprint branch locally and remotely.
14. Start the next sprint from fresh `main`.

## Documentation Rule

This project is being built for open-source handoff. Every sprint must leave behind:

- Updated user-facing and developer-facing docs for changed behavior.
- Enough implementation context for a new contributor to continue without rereading the original product brief.
- A current `LEARNINGS.md` entry capturing mistakes, surprises, and decisions that should not be relearned.
- A sprint note under `docs/sprints/` when the implementation scope or validation story is no longer obvious from the diff alone.

## Minimum Sprint Closeout Checks

The exact list will grow by sprint, but the baseline is:

- Frontend validation and tests.
- Rust formatting and tests.
- The baseline local verification script: `./scripts/verify-local.sh`.
- Any new sprint-specific checks introduced by that sprint.
- A green PR CI run and a healthy post-merge `main` CI run.
- If branch protection is unavailable on the hosting plan, a maintainer-side merge guard such as `./scripts/merge-sprint-pr.sh`.
- Documentation review for accuracy and completeness.

## Branch Naming

Use the `codex/` prefix consistently. Example branch names:

- `codex/sprint-0-bootstrap-foundation`
- `codex/sprint-2-core-entities-search`
- `codex/sprint-5-timers-dashboard-pdf`
