# Repository Layout

This repo uses a single-application layout rather than a monorepo.

## Top-Level Directories

- `src/`
  - Frontend application code.
  - Svelte components, stores, styling, and view-specific UI logic.
- `src-tauri/`
  - Rust/Tauri application code.
  - Database access, command handlers, migrations, packaging configuration, and native integrations.
- `docs/architecture/`
  - High-signal implementation guidance and system-level notes.
- `docs/adr/`
  - Architecture decision records that lock important choices early.
- `docs/process/`
  - Delivery workflow, sprint policy, and other contributor handoff guides.
- `docs/maintainers/`
  - Consolidated maintainer-facing entrypoints, triage guides, and takeover docs.
- `docs/sprints/`
  - Sprint-specific implementation notes, validation exceptions, and handoff context.
- `.github/workflows/`
  - CI and release pipelines.
- `tests/`
  - Frontend tests, Rust integration/unit test helpers, and E2E scaffolding.
- `scripts/`
  - Local developer automation, verification entrypoints, and release-helper tooling.

## Intended Ownership Split

- Frontend/product surface work lives under `src/`.
- Native/backend/data/security work lives under `src-tauri/`.
- Cross-cutting decisions are documented under `docs/`.
- Sprint process rules live under `docs/process/` and are treated as part of the source of truth.
- Sprint execution notes live under `docs/sprints/` and should be added when a sprint changes the contributor contract or leaves behind non-obvious implementation context.

## Bootstrap Conventions

- Keep repo metadata and developer workflow docs current as the app shape evolves.
- Keep `LEARNINGS.md` current; read it before each sprint and update it after each sprint.
- Add new top-level directories only when they clarify ownership or tooling.
- Avoid a package-workspace explosion until there is a concrete reuse need.
