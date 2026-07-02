# Sprint 36: Maintainer-Verified Notarized macOS Release

## Goal

Prove that the repo-owned release automation can execute a real notarized macOS release flow reproducibly, then capture the exact operator evidence and blockers in repo-native docs instead of chat history.

## Current Findings

- The first release workflow dispatch in this repo was the Sprint 36 preflight run on `main`:
  - GitHub Actions run `28616849949`
  - `release_tag=v0.1.0-sprint36-preflight`
  - `publish_release=false`
  - `sign_updater=false`
  - `notarize_macos=true`
- The preflight produced two distinct outcomes:
  - macOS reached `Build notarized macOS desktop bundles` and failed fast because `APPLE_CERTIFICATE` was not configured
  - both Windows variants failed earlier in `Build desktop bundles`, exposing a repo-side Windows runner launch bug in `scripts/release/build-variant.js`
- Linux completed successfully, which confirms the general release workflow wiring and artifact staging path are alive.
- The second preflight run on the Sprint 36 branch after the Windows launcher fix was:
  - GitHub Actions run `28618236675`
  - `release_tag=v0.1.0-sprint36-preflight-2`
  - `publish_release=false`
  - `sign_updater=false`
  - `notarize_macos=true`
- That branch rerun narrowed the remaining failures:
  - Linux completed successfully again
  - macOS failed at the same fast credential gate with `APPLE_CERTIFICATE is required when NOTARIZE_MACOS=true`
  - both Windows variants progressed into the real Tauri bundle step and then failed because `src-tauri/icons/icon.ico` was missing

## Changes In Progress

- Fixed the Windows release helper to launch `node_modules/.bin/tauri.cmd` through a shell-backed spawn path on Windows runners.
- Added regression coverage so Windows release invocations keep using the `.cmd` path with `shell: true` and surface spawn errors instead of silently exiting `1`.
- Added `src-tauri/icons/icon-256.png` and `src-tauri/icons/icon.ico`, and wired them into `src-tauri/tauri.conf.json`, so Windows bundle generation has the reviewed icon assets that `tauri-build` expects.

## Validation

- Passed: `node --test scripts/release/release-artifacts.test.js scripts/release/release-verification.test.js`
- Passed: `git diff --check`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-verify-sprint36b ./scripts/verify-local.sh`
- Observed on GitHub: release preflight run `28616849949`
  - `Build (linux)`: success
  - `Build (macos)`: failure in `Build notarized macOS desktop bundles`
  - `Build (windows-online)`: failure in `Build desktop bundles`
  - `Build (windows-offline)`: failure in `Build desktop bundles`
- Observed on GitHub: branch release preflight run `28618236675`
  - `Build (linux)`: success
  - `Build (macos)`: failure in `Build notarized macOS desktop bundles`
  - `Build (windows-online)`: failure in `Build desktop bundles` because `icons/icon.ico` was missing
  - `Build (windows-offline)`: failure in `Build desktop bundles` because `icons/icon.ico` was missing

## Blockers

- External: no Apple signing/notarization secrets were available to the workflow; `APPLE_CERTIFICATE` was empty in the failed macOS preflight step.
- Repo-side: Windows release builds first needed the shell-backed `.cmd` launch fix, and then exposed the missing `src-tauri/icons/icon.ico` asset once the workflow could finally reach the ordinary Tauri bundle path on GitHub-hosted Windows runners.

## Next Step

- Push the Windows icon asset fix to the Sprint 36 branch and rerun the release preflight.
- If Linux and both Windows variants succeed and macOS still fails only on missing Apple signing inputs, Sprint 36 is conclusively blocked on external credentials rather than repo logic.
