# Sprint 15: GitHub Actions Runtime Refresh

## Goal

Clear the GitHub-hosted runner warnings about deprecated Node 20-based actions without changing the product build steps or the Sprint 14 CI trigger model.

## Delivered

- Queried the official action releases and refreshed the repo to current Node 24-based majors:
  - `actions/checkout@v7`
  - `actions/setup-node@v6`
  - `pnpm/action-setup@v6`
- Updated both always-on CI and the manual release workflow so the shared action stack is consistent across contributor validation and release automation.
- Removed the README and process-doc backlog language that treated the runtime refresh as still pending.
- Added new learnings covering how to verify action runtimes from official metadata instead of guessing from warning text alone.

## Validation

- `gh api repos/actions/checkout/releases/latest`
- `gh api repos/actions/setup-node/releases/latest`
- `gh api repos/pnpm/action-setup/releases/latest`
- `gh api 'repos/actions/checkout/contents/action.yml?ref=v7.0.0' --jq .content | base64 --decode | rg -n "using|runs:"`
- `gh api 'repos/actions/setup-node/contents/action.yml?ref=v6.4.0' --jq .content | base64 --decode | rg -n "using|runs:"`
- `gh api 'repos/pnpm/action-setup/contents/action.yml?ref=v6.0.9' --jq .content | base64 --decode | rg -n "using|runs:"`
- `ruby -e 'require "yaml"; YAML.load_file(".github/workflows/ci.yml"); YAML.load_file(".github/workflows/release.yml"); puts "workflow yaml ok"'`
- `git diff --check`

## Validation Exceptions

- The authoritative proof that the warnings are gone is GitHub Actions on the Sprint 15 PR and the post-merge `main` run. Local validation can confirm YAML syntax and the chosen official versions, but it cannot emulate GitHub-hosted runner deprecation warnings.

## Follow-on Work

- Keep monitoring the GitHub-hosted runner changelog so future runtime deprecations are handled as routine workflow maintenance instead of emergency cleanup.
- Do not mix a future workflow-runtime refresh with unrelated release-secret or signing-key changes unless the sprint is explicitly scoped to release automation.
