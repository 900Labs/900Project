# Sprint 44: Safe Support Bundle and Diagnostics

## Goal

Add a maintainer-facing support artifact that is safe to attach to a public issue by default, while staying backend-owned, deterministic, and explicitly narrower than backups or `.900proj` transfers.

## Delivered

- Added a Rust-owned `export_support_bundle` command and support-bundle models.
- Added a transfer-panel export path in the shell with a dedicated save-dialog filter and localized copy.
- Exported a deterministic JSON artifact that includes:
  - app version, platform, arch, and updater summary
  - workspace encryption, lock state, and aggregate counts
  - whitelisted settings plus `redacted_keys`
  - repo-evidence pointers for release, transfer-fixture, and performance artifacts
  - warning diagnostics for missing or unparseable repo-owned evidence
  - explicit redaction categories
- Kept the redaction boundary narrow:
  - no workspace rows
  - no attachment blobs
  - no absolute workspace paths
  - no passphrases or PIN hashes
- Added a dedicated support-bundle process doc and refreshed roadmap, validation, maintainer-handoff, and architecture references so Sprint 44 starts the continuation lane cleanly.

## Validation

- `./scripts/verify-local.sh`
- `cargo fmt --check --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/private/tmp/900project-sprint44-cargo cargo test --manifest-path src-tauri/Cargo.toml support_bundle -- --nocapture`
- `npm exec -- svelte-check --tsconfig ./tsconfig.json`
- `git diff --check`

## Validation Notes

- The focused automated coverage for this sprint is Rust-side because the key contract is deterministic serialization, redaction, and evidence-diagnostic behavior.
- `npm exec -- svelte-check --tsconfig ./tsconfig.json` passed with the existing five self-closing `iframe` warnings in `src/App.svelte`. Sprint 44 does not change that baseline.
- Sprint 44 does not yet add a dedicated frontend test for the transfer-panel button flow. The shell path currently relies on normal typecheck/build coverage plus manual smoke.
- PR #43 GitHub Actions run `28635718753` did not start the `Frontend` or `Rust` jobs. Check-run annotations on jobs `84921504235` and `84921504231` reported: `The job was not started because recent account payments have failed or your spending limit needs to be increased.` Treat this as an external-state CI blocker, not a Sprint 44 repo regression.

## Next Boundary

- Sprint 45: Workspace Integrity Audit and Repair Drill
- The support bundle should stay diagnostic-only. Sprint 45 can consume it as evidence, but it should not turn the bundle into a repair or transfer format.
