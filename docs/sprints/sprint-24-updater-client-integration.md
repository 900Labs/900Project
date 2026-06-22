# Sprint 24: Updater Client Integration

## Goal

Close the release-consumption gap left after Sprint 22 by wiring the published signed desktop release feed into the app itself: an in-app updater status, check, install, and restart flow for signed builds, while keeping unsigned/dev builds and the offline Windows installer in an explicit disabled state instead of a misleading partial implementation.

## Delivered

- Added Rust-side updater runtime support:
  - `tauri-plugin-updater` dependency plus plugin initialization in `src-tauri/src/lib.rs`
  - `updater_status`, `updater_check`, `updater_install`, and `updater_restart` commands in `src-tauri/src/commands.rs`
  - `UpdaterRuntimeConfig` in `src-tauri/src/updater.rs` to read build-time updater settings, classify disabled states, parse endpoint lists, and summarize available updates
  - pending-update state tracking in `src-tauri/src/state.rs` so install actions only apply the exact reviewed version that was just checked
- Added shared updater contracts and helpers on the frontend:
  - updater status and available-update types in `src/lib/types.ts`
  - invoke wrappers in `src/lib/api.ts`
  - pure helper coverage in `src/lib/updater.ts` and `src/lib/updater.test.ts`
- Added a reusable updater panel component in `src/lib/UpdaterPanel.svelte` and integrated it into the shell:
  - visible while the workspace is unlocked in the main settings/export area
  - also visible while the workspace is locked, because updater actions do not depend on workspace data access
  - surfaces current version, platform, available release metadata, release notes, disabled reasons, and install/restart actions
- Extended the locale catalog in `src/lib/i18n.ts` and `src/lib/i18n.test.ts` so updater copy is present across English, French, Spanish, Arabic, Swahili, and Hindi.
- Tightened release-build gating:
  - updater-capable signed builds now receive runtime updater env values
  - non-updater builds such as `windows-offline` strip updater env so they do not ship misleading partially configured updater surfaces
  - the default updater endpoint can now be derived from `GITHUB_REPOSITORY` as `releases/latest/download/latest.json`
- Updated maintainer documentation in the README, release docs, architecture docs, local-validation notes, and `LEARNINGS.md`.

## Validation

- Passed: `node --test scripts/release/release-artifacts.test.js`
- Passed: `cargo fmt --check --manifest-path src-tauri/Cargo.toml`
- Passed: `git diff --check`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-cargo-check cargo check --manifest-path src-tauri/Cargo.toml`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-cargo-check cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml` with 30 tests

## Validation Notes

- `./scripts/verify-local.sh` still stalled in this Codex desktop environment after printing only `==> Frontend checks`, so the full baseline verifier could not complete cleanly from this shell.
- Direct frontend local binaries hit two distinct environment problems during this sprint:
  - `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json`
  - `./node_modules/.bin/eslint ...`
  - `./node_modules/.bin/tsc --noEmit -p tsconfig.json`
  - all failed immediately under Node 22 with `ERR_INVALID_PACKAGE_CONFIG` while resolving pnpm-installed tool packages
- Package-runner fallbacks continued to show the older no-output stall family:
  - `pnpm exec vitest run src/lib/updater.test.ts src/lib/i18n.test.ts`
  - `pnpm exec tsc --noEmit -p tsconfig.json`
  - both remained attached with no diagnostics until manual interruption
- No validation processes were left running after sprint closeout.

## Follow-on Work

- The updater client currently exposes the minimal reviewed lifecycle: status, check, install, and restart. If future work adds progress UI or richer release-channel selection, keep that logic behind the same Rust-owned updater boundary instead of moving file or network authority into the frontend.
- macOS signing and notarization remain out of scope for this sprint. The updater client is ready for signed artifact consumption, but release operations still need a notarization follow-on slice before public macOS distribution is fully production-ready.
