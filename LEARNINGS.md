# Learnings

This file is mandatory sprint context. Read it before each sprint and update it after each sprint.

## Sprint 0-1 Bootstrap

- Tauri v2 compile-time context generation fails if required icon assets are missing or malformed. Even `cargo check` needs a valid RGBA PNG at the configured icon path.
- `rusqlite` count queries should read into `i64` and then convert, not directly into `usize`.
- In this environment, `pnpm` was not installed even though Node was present. Local bootstrap validation used `npm`, but the repo contract remains `pnpm`; do not silently switch package-manager policy without updating docs and CI.
- `svelte-check` is currently the reliable source of truth for Svelte + TypeScript validation in this repo. Standalone `tsc` generated noisy build artifacts without adding useful signal for the current scaffold, so the TypeScript config now sets `noEmit`.
- CI and local workflow must stay aligned with actual package-manager availability. If `pnpm` lockfile policy is not yet fully established, do not leave CI pinned to `--frozen-lockfile` on a missing lockfile.
- `Cargo.lock` should be committed for this repo because it ships an application, not a reusable Rust library.
- When bootstrapping open-source repos, contributor workflow docs are part of the product. Do not treat them as optional polish.
