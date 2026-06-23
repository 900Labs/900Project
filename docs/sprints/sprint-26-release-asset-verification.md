# Sprint 26: Release Asset Verification

## Goal

Close the next release-operations gap after notarization plumbing by making the publish path self-verifying: the repository should prove that the staged release manifests, copied publish assets, release index, and updater manifest all agree before a draft GitHub release upload is allowed to proceed.

## Delivered

- Added release publish verification helpers in `scripts/release/release-verification.js`:
  - validates that all expected variants are present
  - validates per-variant manifest metadata against the release plan
  - verifies staged file sizes and SHA-256 digests in the publish directory
  - validates `release-index.json` against the collected per-variant manifests
  - validates `latest.json` presence/absence and staged updater-target content
- Added a CLI entrypoint in `scripts/release/verify-publish-assets.js`.
- Added regression coverage in `scripts/release/release-verification.test.js` for:
  - unsigned publish assets
  - signed updater publish assets
  - unexpected `latest.json` on unsigned releases
  - missing `latest.json` on signed releases
  - offline Windows suffix enforcement inside release manifests
- Wired the verifier into the `publish-release` job in `.github/workflows/release.yml` so release uploads now fail before draft-release mutation if the published asset set is inconsistent.
- Added the maintainer-facing package alias `npm run release:verify:publish`.
- Updated README, release-process docs, local-validation docs, architecture notes, sprint notes, and `LEARNINGS.md`.

## Validation

- Planned:
  - `node --test scripts/release/release-artifacts.test.js scripts/release/release-verification.test.js`
  - `git diff --check`
  - targeted local release helper invocation if needed
  - PR CI after the branch is pushed

## Validation Notes

- Sprint 26 started while the final post-merge `main` Tauri smoke job for Sprint 25 was still running, but only after the merged `main` run had already cleared `Frontend` and `Rust` and after the equivalent PR `Tauri Smoke` job on Sprint 25 had already passed. The mainline smoke run remained under watch in parallel.

## Follow-on Work

- The repository now proves release-asset structure and updater-manifest consistency before upload, but a public release still needs maintainer-side platform trust checks such as macOS notarization inspection and installer launch smoke tests.
- macOS release automation still targets the current arm64 runner and does not yet produce universal or Intel-specific artifacts.
