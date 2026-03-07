# 900Project

900Project is an offline-first desktop project management application for SMEs, NGOs, contractors, and public-sector teams in developing economies. It is being built with Tauri v2, Svelte 5, Rust, and SQLite/SQLCipher to deliver enterprise-grade PM workflows without servers, subscriptions, or persistent internet access.

## Product Direction

- Offline-first by default. Core workflows must work with no internet connection.
- Local-first data ownership. User data stays on-device and is exportable.
- Sync-ready architecture. Mutations are recorded in an append-only `change_log`.
- Resource-conscious desktop delivery. The target is low memory usage, fast startup, and modest installer sizes.
- Print-ready workflows. PDF export is a core requirement, implemented in Rust for cross-platform consistency.
- Cross-platform parity. Windows, Linux, and macOS are all supported, with platform-appropriate testing depth.

## Current Status

The repository is in Sprint 0 / Sprint 1 bootstrap. The current priorities are:

1. Establish the repo, tooling, and CI skeleton.
2. Scaffold the Tauri + Svelte + Rust application.
3. Implement the workspace, database, migration, and command foundations.
4. Lock the non-negotiable architectural decisions from the build plan and addendum.

## Core Decisions Already Locked

- **Framework stack:** Tauri v2 + Svelte 5 + Rust.
- **Database:** SQLite with SQLCipher support via `rusqlite`'s vendored SQLCipher feature.
- **Package manager:** `pnpm`.
- **Sync model:** append-only `change_log` with deterministic merge foundations.
- **PDF export:** generated in Rust, not via WebView printing.
- **Windows packaging:** dual NSIS installers:
  - Online installer under the normal size budget.
  - Separate offline installer bundling the full WebView2 runtime.

## Planned Repository Shape

- `src/`: frontend application.
- `src-tauri/`: Rust/Tauri application and database services.
- `docs/architecture/`: system overviews, repo layout, and implementation notes.
- `docs/adr/`: architecture decision records.
- `.github/workflows/`: CI and release automation.
- `tests/`: frontend, Rust, and end-to-end test scaffolding.

## Working Principles

- Avoid network-required product assumptions.
- Keep queryable concepts as first-class schema columns, not ad hoc JSON blobs.
- Preserve forward compatibility for export/import and future peer-to-peer sync.
- Prefer explicit interfaces and predictable data contracts over implicit behavior.
- Treat performance budgets as product requirements, not cleanup work.

## Documentation Index

- [Contribution guide](CONTRIBUTING.md)
- [Learnings log](LEARNINGS.md)
- [Architecture overview](docs/architecture/overview.md)
- [Repository layout](docs/architecture/repo-layout.md)
- [Sprint workflow](docs/process/sprint-workflow.md)
- [ADR 0001: Foundation stack](docs/adr/0001-foundation-stack.md)
- [ADR 0002: Product non-negotiables](docs/adr/0002-product-nonnegotiables.md)
- [ADR 0003: Packaging and security foundations](docs/adr/0003-packaging-and-security-foundations.md)

## Near-Term Milestones

- Sprint 0: repo bootstrap, architecture locks, initial CI.
- Sprint 1: workspace lifecycle, migrations, schema, command boundaries.
- Sprint 2: projects, tasks, hierarchy, search, and core mutation logging.

## Delivery Workflow

- Every sprint runs on its own `codex/sprint-*` branch.
- Before starting a sprint, read [LEARNINGS.md](LEARNINGS.md) and the relevant docs under `docs/`.
- During a sprint, update user-facing and developer-facing docs alongside code changes.
- At sprint close, run the agreed checks with `./scripts/verify-local.sh`, commit with a human-readable message, push the sprint branch, squash merge it to `main`, delete the sprint branch, and only then start the next sprint branch.

## License

Planned license: Apache 2.0, consistent with the architecture plan.
