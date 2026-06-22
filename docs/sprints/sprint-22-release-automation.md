# Sprint 22: Release Automation

## Goal

Close the release-ops gap left after the MVP hardening sprint by turning the manual bundle workflow into an explicit variant-aware release pipeline: standard Linux/macOS builds, online and offline Windows installers, deterministic artifact manifests, and optional signed updater publication plumbing that still stops short of in-app updater client integration.

## Delivered

- Added committed Tauri config overlays for:
  - `src-tauri/tauri.release-updater.conf.json` to enable `createUpdaterArtifacts`
  - `src-tauri/tauri.windows.offline.conf.json` to force the offline WebView2 installer mode
- Added Node-based release helper scripts that:
  - choose the correct Tauri config mix per release variant
  - stage publishable artifacts into a deterministic flat directory
  - rename offline Windows installers with an `-offline-webview2` suffix
  - emit per-variant `release-manifest.json` files
  - aggregate those manifests into `release-index.json`
  - generate static updater `latest.json` from the signed Linux, macOS, and preferred Windows NSIS assets
- Added regression coverage for the release-helper logic, including:
  - boolean workflow-input parsing
  - updater-disabled handling for the offline Windows variant
  - offline Windows artifact renaming
  - updater manifest generation that prefers the Windows NSIS `.exe` path over MSI
- Reworked `.github/workflows/release.yml` so it now:
  - builds explicit `linux`, `macos`, `windows-online`, and `windows-offline` variants
  - uses pinned runner labels instead of floating `*-latest` aliases for artifact-shape stability
  - uploads staged artifacts with zero-compression artifact transport
  - optionally creates or updates a draft GitHub release with `release-index.json` and `latest.json`
- Updated README, architecture docs, release-process docs, and `LEARNINGS.md` so community maintainers can understand the new release contract without reverse-engineering the workflow.

## Validation

- Passed: `node --test scripts/release/release-artifacts.test.js`
- Passed: release-helper integration fixture covering `collect-publish-assets.js` plus `build-static-updater-json.js`
- Passed: `git -c core.pager=cat diff --check --no-ext-diff -- .`
- Passed: `cargo fmt --check --manifest-path src-tauri/Cargo.toml`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-cargo-check cargo check --manifest-path src-tauri/Cargo.toml`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-cargo-check cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml` with 22 tests

## Validation Notes

- Blocked in this Codex desktop environment:
  - `CARGO_TARGET_DIR=/tmp/900project-cargo-check ./scripts/verify-local.sh`
  - `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json`
  - `npm exec -- eslint scripts/release/*.js`
- The baseline verifier and targeted frontend commands both repeated the repo's known silent local Node stall pattern. `./scripts/verify-local.sh` stopped after printing `==> Frontend checks`, and process inspection showed it hanging inside `svelte-check`.
- No frontend validation processes were left running afterward.

## Follow-on Work

- Tauri updater client integration is still out of scope for this sprint. The app does not yet ship the updater plugin, public-key configuration, or endpoint wiring needed to consume `latest.json`.
- macOS signing and notarization credentials remain out of scope. The workflow creates unsigned artifacts and a draft release, but final notarized publication still needs maintainer-managed credentials.
- If the project later needs universal or Intel-specific macOS artifacts, release automation should split that into an explicit additional variant rather than overloading the current `macos-15` arm64 path.
