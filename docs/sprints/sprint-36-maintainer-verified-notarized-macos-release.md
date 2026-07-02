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
- The third branch preflight run after the Windows icon asset fix was:
  - GitHub Actions run `28619593931`
  - `release_tag=v0.1.0-sprint36-preflight-3`
  - `publish_release=false`
  - `sign_updater=false`
  - `notarize_macos=true`
- That third rerun left one blocker only:
  - Linux completed successfully
  - Windows online completed successfully
  - Windows offline completed successfully
  - macOS still failed immediately because `APPLE_CERTIFICATE` was not configured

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
- Observed on GitHub: branch release preflight run `28619593931`
  - `Build (linux)`: success
  - `Build (windows-online)`: success
  - `Build (windows-offline)`: success
  - `Build (macos)`: failure in `Build notarized macOS desktop bundles` because `APPLE_CERTIFICATE` was not configured

## Blockers

- External: no Apple signing/notarization secrets were available to the workflow; `APPLE_CERTIFICATE` was empty in the failed macOS preflight step.
- Repo-side blockers were cleared during Sprint 36: the Windows release helper now launches correctly on GitHub-hosted runners, and the repo now carries the required Windows `.ico` asset for `tauri-build`.

## Next Step

- Merge the repo-side Sprint 36 fixes and documentation to `main`.
- Treat the remaining notarized macOS failure as an external maintainer-credential dependency, then continue the post-polish lane with Sprint 37 release rehearsal and recovery hardening.
