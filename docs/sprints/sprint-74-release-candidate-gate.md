# Sprint 74: Release Candidate Gate

Sprint 74 adds a narrow release-candidate gate for the first public `v0.1.0` release. The goal is to stop maintainers before tagging if version metadata, tag state, public repo metadata, workflow inputs, or release-boundary checks drift from the release contract.

## Goals

- add one Node ESM CLI that prints a single machine-readable JSON preflight report
- verify `package.json`, `src-tauri/tauri.conf.json`, and `src-tauri/Cargo.toml` versions match the requested release tag
- verify the release tag does not already exist locally or remotely
- verify public metadata files and release workflow inputs are present
- include the existing release boundary verifier in the release-candidate report
- report private GitHub repository visibility as a clear maintainer action for pre-tag dry runs, without changing visibility from automation

## Changes

- Added `scripts/release/release-candidate-preflight.js` with exported check helpers and CLI options:
  - `--release-tag`, defaulting to `v0.1.0`
  - `--check-remote-tags`, defaulting to `true`
  - `--allow-private`, defaulting to `false`
  - `--repo-visibility` for explicit local or test injection
- Added `scripts/release/release-candidate-preflight.test.js` covering success, version mismatch, tag mismatch, missing `git`, existing local and remote tags, remote lookup dry-run semantics, workflow input scanning, missing metadata, private visibility action-required behavior, and boundary failure.
- Added `npm run release:candidate` and included the focused test in `npm run test:release`, `npm test`, and `./scripts/verify-local.sh`.
- Updated release process docs with a first-public-`v0.1.0` checklist and explicit maintainer approval boundaries for repository visibility and tag creation/push.
- Updated local validation docs with the focused Sprint 74 command and dry-run expectations.

## Validation

- Passed: `node --test scripts/release/release-candidate-preflight.test.js`
- Passed: `npm run test:release`
- Passed: `npm run release:candidate -- --release-tag v0.1.0 --allow-private true --check-remote-tags false --repo-visibility private`
- Passed: `git diff --check`

## Notes

- The preflight never changes repository visibility, creates tags, pushes tags, or publishes releases.
- `--allow-private true` is only for pre-tag dry runs while the repository is intentionally still private. The final pre-tag check should omit it after maintainer approval makes the repo public.
- Remote tag verification is enabled by default and remains required for the final pre-tag check. Focused local dry runs may disable only that lookup and inject `--repo-visibility private` so Sprint 74 validation does not depend on `origin` or `gh`.
