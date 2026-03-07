# ADR 0002: Product Non-Negotiables

- **Status:** Accepted
- **Date:** 2026-03-07

## Context

The architectural build plan and addendum describe 900Project as a mission-driven tool for environments where internet, power, and server infrastructure are unreliable or unaffordable.

## Decision

The following are product non-negotiables:

1. Offline-first behavior for core workflows.
2. Local-first data ownership.
3. Sync-ready mutation history via `change_log`.
4. Rust-based PDF export for consistent cross-platform behavior.
5. Cross-platform delivery across Windows, Linux, and macOS.
6. Resource-conscious engineering as a first-class requirement.

## Consequences

- New features must not require cloud access to be useful.
- Schema and export/import changes must be reviewed for future sync compatibility.
- Product surfaces that are printable in practice must stay exportable.
- Heavy dependencies need strong justification.
