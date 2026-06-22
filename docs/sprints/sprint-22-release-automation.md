# Sprint 22: Release Automation

## Goal

Close the documented release-workflow gaps by automating the dual Windows installer split, staging deterministic release manifests per build variant, and assembling publishable assets plus optional updater metadata without pretending the desktop client updater is already integrated.

## Delivered

- Added `scripts/release/` helpers for:
  - variant-aware Tauri builds
  - staged bundle copying plus `release-manifest.json` generation
  - publish-asset collection with checksum verification
  - static `latest.json` updater generation
- Added Tauri config overlays for:
  - `bundle.createUpdaterArtifacts = true`
  - Windows offline WebView2 installer mode
- Updated `.github/workflows/release.yml` so the manual workflow now:
  - builds `linux`, `macos`, `windows-online`, and `windows-offline`
  - stages per-variant release directories before artifact upload
  - assembles `assets/*` plus `release-index.json`
  - optionally generates `latest.json`
  - optionally creates or updates a draft GitHub release
- Updated package scripts and local verification so the release-helper tests and `scripts/release/*.js` lint surface are part of the checked-in contributor contract.
- Updated README, architecture docs, process docs, and `LEARNINGS.md` so future maintainers can continue the release lane without relying on chat history.

## Validation

- Passed: `node --test scripts/release/release-artifacts.test.js`
- Passed: `cargo fmt --check --manifest-path src-tauri/Cargo.toml`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-cargo-check cargo check --manifest-path src-tauri/Cargo.toml`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-cargo-check cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml` with 22 tests
- Passed: `ruby -e 'require "yaml"; YAML.load_file(".github/workflows/release.yml"); puts "workflow yaml ok"'`
- Passed: `git -c core.pager=cat diff --check --no-ext-diff -- README.md LEARNINGS.md package.json .github/workflows/release.yml scripts/verify-local.sh scripts/release src-tauri/tauri.release-updater.conf.json src-tauri/tauri.windows.offline.conf.json docs`

## Validation Notes

- Blocked in this Codex desktop environment:
  - `CARGO_TARGET_DIR=/tmp/900project-cargo-check ./scripts/verify-local.sh`
  - `./node_modules/.bin/eslint scripts/release/*.js`
- `verify-local` printed only `==> Frontend checks` before stalling with no diagnostics, matching the repo's existing local Node no-output pattern.
- No live desktop bundle build was attempted locally; the release-helper coverage here validates staged release assembly contracts with fixture artifacts rather than platform bundle production.

## Follow-on Work

- Supply production signing and notarization credentials in repository secrets before using `sign_updater = true` for a real public release.
- Integrate the updater plugin into the desktop client once the release-hosting and signing policy is finalized.
- Add richer attachment conflict review for inline preview and incoming-side binary inspection.
