# Sprint 72: Public Release Foundations

Sprint 72 is a standalone public-release foundation follow-on. It does not reopen the ordered continuation lane after Sprint 67. The goal is to make the v0.1.0 repository readable and safe for public contributors, users, and maintainers before public release.

## Goals

- add Apache-2.0 licensing and notice metadata
- add concise governance, support, security, and code-of-conduct entrypoints
- update package and Cargo metadata for the public repository
- fix the release workflow to use `scripts/release/release-publish-assets.js`
- add a lightweight release boundary guard so GitHub workflow `node scripts/...` references fail when they point at missing repo scripts
- refresh README, contributing, release, local-validation, and maintainer handoff docs for public repo readiness

## Changes

- Added root public metadata files: `LICENSE`, `NOTICE`, `CODE_OF_CONDUCT.md`, `GOVERNANCE.md`, `SUPPORT.md`, and `SECURITY.md`.
- Updated `package.json` and `src-tauri/Cargo.toml` with Apache-2.0, repository, homepage, author, and publication metadata.
- Updated `.github/workflows/release.yml` to call the existing `scripts/release/release-publish-assets.js` entrypoint in both publish steps.
- Extended `scripts/release/release-boundary-regressions.js` and its tests so `npm run release:boundary` fails when workflow `run: node scripts/...` commands reference missing script paths.
- Hardened the workflow script-path guard so equivalent `node ./scripts/...` references are normalized and checked against real files.
- Updated public contributor, issue, PR, release, local-validation, and maintainer routing docs to point at the new public metadata and privacy-safe support/security boundaries.

## Validation

- Passed: `node --test scripts/release/release-boundary-regressions.test.js`
- Passed: `./node_modules/.bin/eslint scripts/release/release-boundary-regressions.js scripts/release/release-boundary-regressions.test.js`
- Passed: `npm run release:boundary`
- Passed: `node --test scripts/contributors/starter-kit.test.js scripts/contributors/validation-sandbox.test.js scripts/maintainers/evidence-freshness.test.js`
- Passed: `cargo metadata --manifest-path src-tauri/Cargo.toml --format-version 1 --no-deps`
- Passed: `git diff --check`

## Notes

- This sprint changes release metadata, docs, and release guardrails only. It does not change product runtime behavior.
- Public issues and pull requests should not include private workspace data, attachment blobs, secrets, local absolute paths, or personal data by default.
