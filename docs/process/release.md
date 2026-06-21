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

Current behavior:

1. Builds desktop bundles on Linux, Windows, and macOS.
2. Uploads bundle artifacts from `src-tauri/target/release/bundle/**`.

## Current Operator Checklist

1. Start from `main` after the target sprint has been squash-merged.
2. Run `./scripts/verify-local.sh`.
3. Confirm the sprint notes and `LEARNINGS.md` are up to date.
4. Trigger the `Release` workflow with the intended tag.
5. Download and inspect the uploaded artifacts for each platform.
6. Create the public GitHub release only after signing/notarization requirements are met.

## Known Release Gaps

- The dual Windows installer contract is only partially automated. The normal NSIS build is covered; the offline WebView2-bundled installer still needs a dedicated release path.
- Signed updater publishing is not fully wired yet. The repo now has release scaffolding, but production signing keys and final updater client integration are still pending.
- macOS signing and notarization credentials are not yet represented in workflow secrets.
- The Actions stack still emits GitHub's Node 20 deprecation warnings for some reused actions. That runtime refresh remains a workflow follow-on, not a release blocker.
