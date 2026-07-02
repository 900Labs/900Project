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
  - `notarize_macos`

Current behavior:

1. Builds four explicit release variants:
   - `linux` on `ubuntu-24.04`
   - `macos` on `macos-15`
   - `windows-online` on `windows-2022`
   - `windows-offline` on `windows-2022`
2. Stages deterministic release artifacts plus a per-variant `release-manifest.json` before upload.
3. Renames the offline Windows installer artifacts with an `-offline-webview2` suffix so they can coexist with the normal Windows installer in one release.
4. Uses the repo-owned Windows icon asset set, including `src-tauri/icons/icon.ico`, during Tauri bundle generation. The Windows resource step does not accept a PNG-only icon set.
5. When `sign_updater=true`, enables Tauri `createUpdaterArtifacts` for Linux, macOS, and Windows online builds only.
6. When `sign_updater=true`, the release helper also injects the updater runtime config into updater-capable builds:
   - `NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY` from the repo variable `TAURI_UPDATER_PUBLIC_KEY`
   - `NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS` from the environment if set, otherwise a derived `https://github.com/<owner>/<repo>/releases/latest/download/latest.json` URL from `GITHUB_REPOSITORY`
7. When `notarize_macos=true`, only the notarized macOS build step receives Apple signing and notarization inputs, and the macOS build additionally:
   - requires `APPLE_CERTIFICATE` plus `APPLE_CERTIFICATE_PASSWORD`
   - accepts either Apple ID auth (`APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID`) or App Store Connect API-key auth (`APPLE_API_KEY`, `APPLE_API_ISSUER`, plus `APPLE_API_KEY_CONTENT` or `APPLE_API_KEY_PATH`)
   - materializes `APPLE_API_KEY_CONTENT` to a temporary `AuthKey_<key-id>.p8` file and passes the resulting `APPLE_API_KEY_PATH` only to the macOS Tauri build child process
   - prefers `APPLE_API_KEY_CONTENT` over `APPLE_API_KEY_PATH` when both are configured, so GitHub-hosted releases do not accidentally use a stale runner-local path
8. When `publish_release=true`, downloads the staged artifacts, writes an aggregate `release-index.json`, optionally writes a static updater `latest.json`, verifies the published asset set, and only then creates or updates a draft GitHub release with the assembled assets.

## Workflow Inputs

- `release_tag`: required SemVer-like tag, typically `v0.x.y`.
- `publish_release`: when `true`, the workflow uploads assets to a draft GitHub release instead of leaving them only as workflow artifacts.
- `sign_updater`: when `true`, the build expects signing secrets and emits signed updater-compatible assets plus `latest.json` during draft-release publication.
- `notarize_macos`: when `true`, the macOS build expects Apple signing credentials and notarization auth. Other platform build steps do not receive the Apple env.

## Release Artifacts

- Linux:
  - standard bundles such as `.AppImage`, `.deb`, or `.rpm` if produced by the runner toolchain
  - when updater signing is enabled, the AppImage plus `.AppImage.sig`
- macOS:
  - standard `.dmg`
  - when updater signing is enabled, `.app.tar.gz` plus `.app.tar.gz.sig`
- Windows online:
  - normal `.exe` and `.msi` installers
  - when updater signing is enabled, matching `.sig` files
  - `latest.json` prefers the NSIS `.exe` updater path over MSI so the updater stays aligned with the default Windows download path
- Windows offline:
  - offline-WebView2 `.exe` and `.msi` installers renamed with `-offline-webview2`
  - no updater artifacts, because this variant is for disconnected manual installs rather than in-app update delivery

## Publish Verification

- Workflow step: `Verify published release assets`
- Script: `node scripts/release/verify-publish-assets.js`
- Package alias: `npm run release:verify:publish`

The verifier checks:

- all four expected release variants are present
- every staged asset in the per-variant manifests exists in the publish directory
- file sizes and SHA-256 digests still match the staged `release-manifest.json` values
- `release-index.json` matches the collected manifests exactly
- `latest.json` is absent when `sign_updater=false`
- `latest.json` is present and matches the staged updater artifacts when `sign_updater=true`

Local example:

```bash
npm run release:verify:publish -- \
  --downloads-root release-downloads \
  --asset-directory release-publish \
  --release-tag v0.1.0 \
  --sign-updater true \
  --repo 900Labs/900Project
```

## Secrets

- `TAURI_SIGNING_PRIVATE_KEY`
- `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`

These are only required when `sign_updater=true`. The workflow deliberately keeps draft-release creation separate from updater signing so forks and contributor repos can still exercise the standard bundle path without production signing material.

When `notarize_macos=true`, the workflow also expects:

- Required for signing:
  - `APPLE_CERTIFICATE`
  - `APPLE_CERTIFICATE_PASSWORD`
- Required for Apple ID notarization:
  - `APPLE_ID`
  - `APPLE_PASSWORD`
  - `APPLE_TEAM_ID`
- Required for App Store Connect API-key notarization:
  - `APPLE_API_KEY`
  - `APPLE_API_ISSUER`
  - one of:
    - `APPLE_API_KEY_CONTENT`
    - `APPLE_API_KEY_PATH`

Repo variables supported for optional non-secret metadata:

- `APPLE_API_KEY_PATH`
- `APPLE_SIGNING_IDENTITY`
- `APPLE_PROVIDER_SHORT_NAME`

Recommended GitHub Actions setup:

- Use `APPLE_API_KEY_CONTENT` for GitHub-hosted CI and release runners rather than `APPLE_API_KEY_PATH`. The release helper writes the secret contents to a reviewed temporary `AuthKey_<key-id>.p8` file, prefers that content when both content and path are present, and deletes the temporary file after the build process exits.
- Keep `APPLE_API_KEY_PATH` for trusted local maintainer runs or self-hosted runners where the key already exists on disk.
- Use `npm run release:verify:publish` after downloading workflow artifacts locally if a maintainer wants the same structural verification outside GitHub Actions.

## Repo Variables and Build-Time Updater Inputs

- Repo variable: `TAURI_UPDATER_PUBLIC_KEY`
  - required when `sign_updater=true`
  - injected into the build as `NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY`
- Optional environment override: `NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS`
  - if omitted, the release helper derives the GitHub Releases `latest.json` URL from `GITHUB_REPOSITORY`
- Release helper behavior:
  - updater config is stripped from non-updater builds such as `windows-offline`
  - updater config is also stripped from standard unsigned/manual builds unless `sign_updater=true`
  - the shell therefore shows an explicit disabled state for builds that intentionally do not embed updater metadata

## Current Operator Checklist

1. Start from `main` after the target sprint has been squash-merged.
2. Run `./scripts/verify-local.sh`.
3. Confirm the sprint notes and `LEARNINGS.md` are up to date.
4. Trigger the `Release` workflow with the intended `release_tag`.
5. Set `sign_updater=true` only when the updater signing secrets are available and the release should emit `latest.json`.
6. Set `notarize_macos=true` only when the Apple signing certificate and one complete notarization auth mode are configured.
7. Set `publish_release=true` when the workflow should create or update a draft GitHub release instead of leaving assets only in the workflow run.
8. Inspect the draft release or downloaded workflow artifacts:
   - verify the offline Windows artifact names end with `-offline-webview2`
   - verify `release-index.json` matches the expected variant/file inventory
   - verify `latest.json` exists only when updater signing was enabled
   - rerun `npm run release:verify:publish` locally if you downloaded the release artifacts outside the GitHub workflow and want the same manifest/checksum verification before publication
   - if macOS notarization was enabled, validate the DMG or unpacked app with the usual maintainer-side Apple verification commands before public release
   - if a signed updater-capable build was produced, open the app and confirm the updater panel reports an enabled state instead of a missing-config reason
9. Publish the GitHub draft release manually only after any external signing/notarization requirements are satisfied.

## Known Release Gaps

- The updater client is now wired into the app runtime, but it only becomes active in builds that embed the public key and updater endpoints. Unsigned/dev builds and the offline Windows installer intentionally remain updater-disabled.
- The workflow now represents the macOS signing/notarization credential contract, but it still depends on maintainer-provided Apple credentials and a real notarized release rehearsal outside CI. The first Sprint 36 preflight run on `main` failed immediately in the macOS notarized build step because `APPLE_CERTIFICATE` was not configured.
- The publish verifier proves structure, checksums, and updater manifest consistency, but it does not replace maintainer-side platform trust checks such as Apple notarization inspection or installer launch smoke tests.
- The pinned macOS release runner is `macos-15`, which currently produces an arm64 updater target. Universal or Intel-specific macOS release automation would be a separate follow-on slice.
- Windows release runners need a shell-backed launch path for `node_modules/.bin/tauri.cmd`. The Sprint 36 preflight exposed that `spawnSync(...)` on the `.cmd` file without `shell: true` fails fast and silently on GitHub-hosted Windows runners unless the release helper surfaces the spawn error explicitly.
