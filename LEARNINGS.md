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

## Sprint 2 Core Entities and Search

- `TaskTreeNode` should stay a flat hierarchy-row payload with `depth` and `path`; do not silently switch frontend and backend between flat and nested tree shapes.
- `TaskUpdateRequest` must include `project_id`, and the backend should validate that the update stays within the task's existing project. That check closes off an easy future sync/import integrity bug.
- FTS `MATCH` input should be normalized before it hits SQLite. Passing user text straight into `MATCH` is fragile and makes search behavior harder to reason about.
- Invalid Svelte block syntax can present as tooling weirdness instead of a clean compiler error. In this sprint, `{#if expr as value}` was wrong; `{@const value = expr}` followed by `{#if value}` was the correct shape.
- In this Codex desktop execution environment, Node-based validation commands intermittently remained open without diagnostics, even when simple Rust checks completed normally. Treat that as an environment troubleshooting item, document it, and rerun the same commands in a normal terminal before assuming the repo is broken.
- `actions/setup-node` with `cache: pnpm` requires a committed `pnpm-lock.yaml`. Until the repo actually carries that lockfile, keep CI install steps explicit and do not enable pnpm cache assumptions.
- Linux CI for Tauri is not just Rust toolchain plus Node. `cargo check` itself will fail on Ubuntu runners without the GTK/WebKit/pkg-config dependencies installed first.
- Tauri AppImage bundling needs an explicit square bundle icon in `tauri.conf.json`. A compile-time icon alone is not enough for Linux packaging, and a missing bundle icon will fail late in the smoke build after the binary already compiled.
