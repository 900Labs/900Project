# ADR 0001: Foundation Stack

- **Status:** Accepted
- **Date:** 2026-03-07

## Context

900Project needs a desktop stack that is lightweight, cross-platform, offline-capable, and maintainable by a small core team.

## Decision

Use:

- Tauri v2 for the desktop shell.
- Svelte 5 for the frontend.
- Rust for backend/native logic.
- SQLite as the local database.
- SQLCipher for encryption at rest.
- `pnpm` as the JavaScript package manager.

## Why

- Tauri avoids bundling Chromium and keeps memory and installer sizes lower than Electron.
- Svelte 5 aligns with the need for fine-grained UI updates on large task surfaces.
- Rust is appropriate for data integrity, export/import, timers, PDF generation, and background work.
- SQLite matches the local-first product shape.
- SQLCipher is the shortest path to credible encrypted workspaces without inventing custom cryptography.
- `pnpm` gives efficient installs and leaves room for future workspace growth.

## Consequences

- The repo must carry both frontend and native build concerns from day one.
- Rust owns security-sensitive and performance-critical operations.
- Encryption support is a baseline capability, not a later rewrite.
