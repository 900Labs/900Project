# Sprint 17: Integrity and Validation Hardening

## Goal

Close the code-review findings that could corrupt local data or make local validation unreliable before adding more product surface area.

## Delivered

- Removed duplicate conflict-copy artifacts from the source, docs, config, and workflow trees after comparing them against the tracked files.
- Repaired local frontend dependencies with the repository-pinned `pnpm@10.6.2` path and updated `scripts/verify-local.sh` to use local tool binaries by default while preserving an explicit pinned-pnpm runner override.
- Added backend guards for:
  - task parent cycles
  - task dependency cycles
  - active timer deletion through task or project delete paths
  - task-linked attachment creation against missing, deleted, or cross-project tasks
  - backup destinations that point at the open workspace
  - newer or unsupported `.900proj` manifest/schema versions
- Hardened bundle import so task parent graphs and dependency graphs are validated before imported records and attachment blobs are committed.
- Updated architecture, validation, and learnings docs to record the new enforced invariants.

## Validation

- `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json`
- `./node_modules/.bin/eslint src/lib src/main.ts vite.config.ts vitest.config.ts playwright.config.ts eslint.config.js`
- `./node_modules/.bin/vitest run`
- `./node_modules/.bin/vite build`
- `cargo fmt --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-cargo-check cargo check --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-cargo-check cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml`
- `./scripts/verify-local.sh`

## Validation Notes

- The direct frontend tool invocations were run first to isolate the repaired `node_modules` state from the verifier script change.
- `VERIFY_FRONTEND_RUNNER=pnpm ./scripts/verify-local.sh` still reached the known no-diagnostics `pnpm run check` stall in this Codex desktop environment, so the verifier default now uses local binaries directly.
- `VERIFY_FRONTEND_RUNNER=npm-exec` remains available, but it is not the preferred fallback here because npm's runner can stall before tool output on this machine.

## Follow-on Work

- Manual conflict resolution remains review-only. Keep the no-partial-write import contract until in-app resolution actions are designed and tested.
- Future sync work should reuse the same task graph validation helpers instead of creating a separate import-only rule set.
