# Sprint 16: Manual Merge Guard

## Goal

Make the documented sprint closeout policy enforceable even on a private repository plan that does not offer protected-branch check enforcement for `main`.

## Delivered

- Added `scripts/merge-sprint-pr.sh`, a maintainer-side merge guard that:
  - waits for `gh pr checks` to go green
  - squash-merges the PR only after those checks pass
  - finds the exact post-merge `main` CI run by merge commit SHA
  - waits for that specific `main` run to finish
- Updated sprint workflow and README delivery guidance to point maintainers at the merge-guard script instead of relying on GitHub to block premature merges.
- Updated architecture and learnings docs to record the hosting-plan limitation we observed:
  - protected-branch enforcement is not available for this private repository tier
  - `gh pr merge --auto` is therefore not a sufficient safety gate on its own

## Validation

- `zsh -n scripts/merge-sprint-pr.sh`
- `scripts/merge-sprint-pr.sh --help`
- `git diff --check`
- `gh pr view 14 --json mergedAt,statusCheckRollup`
- `gh run list --limit 3 --branch main --json databaseId,headSha,status,conclusion,workflowName,displayTitle`

## Validation Exceptions

- The script intentionally performs real merges when run against an open PR, so the safe local validation here is syntax, help output, and verification against already-merged PR metadata. The authoritative end-to-end proof comes from using the script on the next sprint PR.

## Follow-on Work

- If the repository becomes public or moves to a plan that supports protected-branch enforcement, keep the merge-guard script anyway. It still provides a consistent maintainer workflow and explicit wait-for-main semantics.
- Do not reintroduce `gh pr merge --auto` into sprint closeout automation unless branch protection is confirmed to enforce the required checks for this repo.
