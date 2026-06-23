# Sprint 25: macOS Notarization Plumbing

## Goal

Close the remaining release-operations gap after the updater client sprint by teaching the manual release workflow how to pass reviewed macOS signing and notarization credentials into Tauri builds without hard-coding maintainer-specific file paths or sprawling platform logic across the workflow YAML.

## Delivered

- Added optional macOS notarization control to `.github/workflows/release.yml`:
  - new `notarize_macos` `workflow_dispatch` input
  - Apple signing and notarization secrets wired only into the notarized macOS build step
  - optional non-secret repo variables for `APPLE_SIGNING_IDENTITY` and `APPLE_PROVIDER_SHORT_NAME`
- Extended the release helper in `scripts/release/release-artifacts.js`:
  - validates the exact Tauri macOS signing contract before `tauri build`
  - strips Apple signing env from non-macOS builds and from macOS builds where notarization is disabled
  - supports both Apple ID auth and App Store Connect API-key auth
  - prefers `APPLE_API_KEY_CONTENT` over a configured `APPLE_API_KEY_PATH`, materializes the content into a temporary `AuthKey_<key-id>.p8` file, and deletes it after the child build exits
- Updated `scripts/release/build-variant.js` so release builds use the prepared child env plus cleanup instead of only updater env normalization.
- Added release-helper regression coverage in `scripts/release/release-artifacts.test.js` for:
  - required certificate validation
  - incomplete Apple ID auth rejection
  - Apple env stripping on non-macOS builds
  - temporary API-key file materialization and cleanup
  - API-key content precedence over stale path config
- Updated README, release docs, architecture docs, and `LEARNINGS.md` so maintainers can reproduce the release contract without chat history.

## Validation

- Planned:
  - `node --test scripts/release/release-artifacts.test.js`
  - `git diff --check`
  - local Rust checks if no release-helper changes touch Rust code paths indirectly
  - PR CI once the sprint branch is pushed

## Validation Notes

- Sprint 25 branched from the merge commit after PR #23 was already green and local `main` was synced, but the matching post-merge `main` GitHub Actions run `27986366688` remained stuck in an `in_progress` state with a frozen `updatedAt` timestamp. The branch-start exception was documented here rather than blocking the repo indefinitely on stale GitHub metadata.

## Follow-on Work

- This sprint adds the credential plumbing and validation contract, not a completed public notarized release. A maintainer still needs to run the workflow with real Apple credentials and verify the resulting macOS artifacts before public publication.
- The macOS release workflow still targets `macos-15` and therefore the current arm64 updater target. Universal or Intel-specific release automation remains separate work.
