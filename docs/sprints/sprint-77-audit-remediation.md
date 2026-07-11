# Sprint 77 — Repository Audit Remediation

## Goal

Close the code, portability, release, public-artifact, dependency, CI, and maintainability findings from the July 2026 repository audit without widening the product into a hosted service or generic filesystem tool.

## Delivered

- Added operation-wide app-lock authorization, current-PIN reconfiguration proof, and race coverage.
- Hardened attachment previews and centralized sandboxed PDF rendering.
- Bounded `.900proj` parsing before allocation and validated portable semantics before writes.
- Advanced workspace schema to 6 so recurring rules are first-class portable records.
- Made export snapshot-consistent and attachment import publication rollback-safe.
- Corrected Gantt dependency math and CSV spreadsheet-cell safety.
- Hardened release staging, draft publication, updater relationships, workflow secret parsing, and native bundle identity.
- Rebuilt issue, recovery, witness, and dossier packagers around strict public-safe schemas and atomic output.
- Added explicit CSP, patched Rust dependency advisories, and CI-owned Playwright browser-shell coverage.
- Split i18n data and archive parsing into smaller modules and centralized the iframe security boundary.

## Maintained Limits

- Physical `.900proj` ZIP: 528 MiB.
- ZIP central directory: 8 MiB.
- Manifest: 1 MiB.
- Manifest file entries: 4,096, plus `manifest.json` in the archive.
- Expanded bytes per entry: 64 MiB.
- Total expanded payload: 512 MiB.
- Imported timestamps: from 2000-01-01 UTC through current time plus 24 hours.
- Task hierarchy depth: 4,096.
- Progress-report timeline: 3,660 days.
- Recurrence catch-up: 512 generated tasks per materialization pass.

These values deliberately leave room for real offline project attachments while placing explicit CPU, memory, and iteration bounds around untrusted portable input.

## Validation

The final local code freeze passed 99 Rust tests, 115 Vitest tests, 217 Node tests, 103 maintainer tests, 98 release tests, one Playwright Chromium smoke, Cargo audit/check/format, Svelte check, ESLint, production frontend build, and `git diff --check`.

## Release Caveats

- The fixed `mainBinaryName` and native-bundle verifier are code-complete, but the stale pre-fix macOS app still fails the verifier. Regenerate it before release publication.
- The host DMG script stalled after app bundling; rerun DMG packaging on a release-capable macOS environment.
- Browser E2E cannot validate Tauri IPC, the asset protocol, native PDF rendering, or WebView CSP enforcement. Run a native PDF preview/open fallback smoke on the regenerated app.
- Cargo audit still reports informational legacy dependency warnings. They are not part of the three remediated advisories and remain dependency-maintenance work.
