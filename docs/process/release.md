# Release Process

This repo now has two automation layers:

- `CI`: always-on validation for sprint branches and pull requests.
- `Release`: manual cross-platform desktop bundle creation for release candidates and public versions.

## CI

- Workflow: `.github/workflows/ci.yml`
- Runs on pull requests targeting `main` and on post-merge pushes to `main`.
- Avoids duplicate sprint-branch `push` plus `pull_request` runs by not validating raw `codex/sprint-*` pushes directly.
- Uses `github.head_ref || github.ref_name` in the workflow-level concurrency key so PR and branch naming stay aligned when cancellation does apply.
- Runs frontend checks, Rust checks, and a Linux Tauri smoke build.

## Manual Release Workflow

- Workflow: `.github/workflows/release.yml`
- Trigger: `workflow_dispatch`
- Required input:
  - `release_tag`
- Optional input:
  - `publish_release`
  - `sign_updater`

Current behavior:

1. Builds four explicit variants:
   - `linux`
   - `macos`
   - `windows-online`
   - `windows-offline`
2. Uses `scripts/release/build-variant.js` so each matrix entry calls the same checked-in variant contract instead of hard-coding Tauri flags inline in YAML.
3. Stages copied bundle output plus `release-manifest.json` with hashes and bundle metadata under `artifacts/release/<variant>/`.
4. Uploads the staged variant directories as workflow artifacts.
5. Reassembles publishable assets on Ubuntu with `scripts/release/collect-publish-assets.js`, producing:
   - `assets/*`
   - `release-index.json`
6. When `sign_updater` is enabled and the signing secrets are present, builds a Tauri-compatible static updater feed at `latest.json`.
7. When `publish_release` is enabled, creates or updates a draft GitHub release and uploads:
   - assembled installer/update assets
   - `release-index.json`
   - `latest.json` when present

## Current Operator Checklist

1. Start from `main` after the target sprint has been squash-merged.
2. Run `./scripts/verify-local.sh`.
3. Confirm the sprint notes and `LEARNINGS.md` are up to date.
4. Trigger the `Release` workflow with the intended tag.
5. Use `sign_updater = true` only when `TAURI_SIGNING_PRIVATE_KEY` and any related signing secrets are configured for the repository.
6. Download and inspect the staged per-variant artifacts and the assembled publish bundle.
7. Review `release-index.json` and, when generated, `latest.json` before making a release public.
8. Leave the GitHub release in draft until signing/notarization expectations are satisfied.

## Known Release Gaps

- The workflow now stages and publishes updater metadata, but the desktop client does not yet consume it because the updater plugin has not been integrated into the shipped shell.
- Production signing keys, Windows/macOS signing policy, and macOS notarization credentials still need real operator provisioning outside the repository.
- The current macOS build follows the runner architecture it is executed on; universal-binary or dual-arch release strategy remains a separate packaging decision.
