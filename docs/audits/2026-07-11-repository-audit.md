# Repository Audit — 2026-07-11

## Scope

This audit covered the desktop runtime, workspace and `.900proj` portability boundaries, attachment preview, scheduling, release automation, public-safe maintainer artifacts, dependencies, CI/E2E, and the repository's largest modules. The review used a builder/reviewer control-tower loop: each implementation tranche was independently re-audited, and reviewer findings were returned to the builder until signoff.

## Remediation Status

| Area | Result |
| --- | --- |
| App lock | Current-PIN proof is required for reconfiguration or disable; generic settings cannot read/write lock secrets; protected operations hold a session authorization guard for their full lifetime. |
| Attachment preview | PDF MIME is canonicalized, MIME confusion and active image types fail closed, and all PDF rendering uses one sandboxed iframe component. |
| `.900proj` archives | Physical, central-directory, manifest, entry-count, per-entry, and cumulative expansion limits are enforced before or during bounded reads. Paths, inventory, sizes, and hashes are exact. |
| Portable semantics | Project ownership, relationships, domain values, timestamps, versions, change identity/history, tombstones, task labels, recurring rules, and target collisions are validated before writes. Export uses one SQLite snapshot. |
| Import atomicity | SQL changes and attachment publication are coordinated with staged files, backup/rollback, failure injection, and no-partial-write tests. |
| Device identity | First-run identity publication is no-clobber and concurrency-safe, with failure cleanup and malformed-existing-file preservation. |
| Gantt | FS/SS/FF/SF relations, signed lag/lead, tied paths, and exact controlling dependency edges are covered. |
| CSV | User-controlled spreadsheet cells are formula-neutralized while typed negative numeric values remain numeric. |
| Release automation | Staging and publish preparation are canonical, non-overlapping, symlink-safe, temp-first, verified, and atomic. GitHub uploads are draft-only and exact-inventory. |
| Public-safe artifacts | Issue, recovery, witness, and dossier packs use strict schemas, exact inventories, bounded atomic output, privacy/path scanning, and source identity checks. |
| Workflow boundary | GitHub Actions YAML is structurally parsed; effective workflow/job/step secret scope and shell-wrapped Node script paths are validated. |
| CSP and dependencies | Explicit production/dev CSPs are enforced. `anyhow 1.0.103`, `plist 1.10.0`, and `quick-xml 0.41.0` close RUSTSEC-2026-0190/0194/0195. |
| E2E/CI | Playwright owns its Vite server, tests the limited browser shell honestly, and runs in CI with Chromium, retries, traces, and failure artifacts. |
| Module boundaries | PDF iframe rendering is centralized; i18n is split behind a stable facade; low-level ZIP parsing is isolated from database merge logic. |
| Native entrypoint | `mainBinaryName` now selects `nine-hundred-project`; release staging verifies the built macOS app's executable identity. |

## Verified Gates

- Rust: 99 tests across library and binary targets, plus Cargo format/check.
- Frontend: 115 Vitest tests.
- Repository Node suites: 217 tests after the native-entrypoint guard was added.
- Maintainer suite: 103 tests.
- Release suite: 98 tests.
- Playwright Chromium browser-shell smoke: 1 test.
- Svelte check: 0 errors and 0 warnings.
- ESLint, production frontend build, and `git diff --check`: passed.
- Cargo audit: 0 vulnerabilities; RUSTSEC-2026-0190, RUSTSEC-2026-0194, and RUSTSEC-2026-0195 absent. Twenty informational legacy warnings remain (17 unmaintained, 3 unsound) and should be tracked as dependency maintenance rather than silently treated as vulnerabilities.

## Remaining Release Proof

The pre-fix macOS app bundle is intentionally rejected because its `CFBundleExecutable` is `compatibility-matrix`. The source/configuration fix and regression guard are complete, but the host approval limit prevented regeneration after the fix. Before publishing a native macOS artifact, rebuild it and run:

```bash
npm run release:verify:native-bundle
```

Full DMG packaging also stalled in the host `bundle_dmg.sh` after the app bundle was created. Treat DMG generation and a native PDF-preview smoke as release-candidate checks, not as completed evidence from this audit.
