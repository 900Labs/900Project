# Sprint 14: CI Dedup and Workflow Hygiene

## Goal

Stop burning duplicate GitHub Actions minutes for every sprint-branch push plus PR sync while keeping the same validation contract for contributors and maintainers.

## Delivered

- Narrowed `CI` workflow triggers to:
  - pull requests targeting `main`
  - post-merge pushes to `main`
- Removed direct `codex/**` push validation from the always-on CI workflow so sprint work no longer runs twice just because a branch was both pushed and attached to a PR.
- Normalized the CI concurrency key to `github.head_ref || github.ref_name` so branch naming stays aligned across `pull_request` and `push` events.
- Updated the sprint workflow and release-process docs so contributors know where CI now runs:
  - on the PR to `main`
  - again on the merged `main` commit
- Updated README status and architecture notes to reflect the new workflow model and the remaining GitHub Actions runtime-refresh follow-on.

## Validation

- `ruby -e 'require \"yaml\"; YAML.load_file(\".github/workflows/ci.yml\"); puts \"ci.yml ok\"'`
- `git diff --check`

## Validation Exceptions

- Local app-level verification remains subject to the already-documented Sprint 13 Codex desktop Node-tooling failures. This sprint changed workflow and docs only, so the authoritative end-to-end validation signal is GitHub Actions on the sprint PR and the post-merge `main` run.

## Follow-on Work

- Refresh GitHub Actions dependencies that still emit Node 20 deprecation warnings under GitHub's current runner policy.
- Keep the release workflow separate from this dedup change unless a future sprint deliberately takes on workflow modernization across both CI and release automation.
