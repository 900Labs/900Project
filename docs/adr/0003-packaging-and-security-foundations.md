# ADR 0003: Packaging and Security Foundations

- **Status:** Accepted
- **Date:** 2026-03-07

## Context

The implementation addendum resolves several ambiguous architecture questions that affect repo bootstrap, packaging, and security.

## Decision

- Use SQLCipher from the first workspace-capable release.
- Preserve dual Windows installers:
  - Online NSIS installer for the normal download path.
  - Offline NSIS installer for disconnected environments.
- Treat local-only tables as a deliberate contract rather than an implementation shortcut.
- Generate PDFs in Rust rather than relying on WebView printing APIs.

## Consequences

- Encryption support must be considered in migration and workspace-open flows early.
- Release automation must account for two Windows artifacts.
- Export/import code must respect local-only vs sync-participating data boundaries.
- PDF generation belongs in the Rust/backend lane, not the frontend.
