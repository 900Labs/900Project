# Sprint 51: Recovery And Durability Drill

Sprint 51 adds one repo-owned recovery drill that composes the existing backup, import, integrity-audit, compatibility, and explicit repair-boundary surfaces into one maintainer-facing report.

## What Landed

- New Rust recovery module: `src-tauri/src/recovery_drill.rs`
- New CLI entrypoint: `src-tauri/src/bin/recovery-drill.rs`
- New package alias: `npm run maintainer:recovery:drill`
- New process note: `docs/process/recovery-durability-drill.md`
- Maintainer routing updates across the ops kit, handoff pack, rotation drill, issue triage, README, local validation, and merge/transfer architecture docs

## Report Contract

The command writes `artifacts/recovery-drill/report.json` and prints the same machine-readable report to stdout. The report includes:

- one nested compatibility rerun at `compatibility-matrix/report.json`
- one recoverable round-trip scenario
- one recoverable orphan-blob repair scenario
- one blocked newer-bundle scenario
- one manual-intervention checksum-mismatch scenario

Each scenario records:

- a stable scenario id
- one top-level classification
- step-level statuses
- artifact paths for the owning evidence

## Important Boundary

Sprint 51 makes one durability boundary explicit instead of leaving it implicit:

- SQLite workspace backup validates the database file path only
- attachment durability is still proven through `.900proj` import/export plus integrity-audit evidence

That prevents the drill from pretending a database backup alone preserved attachment blobs when the product stores attachments outside SQLite by design.

## Validation

Passed locally:

- `cargo fmt --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-sprint51-check cargo test --manifest-path src-tauri/Cargo.toml recovery_drill -- --nocapture`
- `CARGO_TARGET_DIR=/tmp/900project-sprint51-check cargo test --manifest-path src-tauri/Cargo.toml --bin recovery-drill -- --nocapture`
- `CARGO_TARGET_DIR=/tmp/900project-sprint51-check cargo run --manifest-path src-tauri/Cargo.toml --bin recovery-drill -- run --root /tmp/900project-sprint51-artifacts --force`
- `node --test scripts/maintainers/rotation-drill.test.js`

GitHub PR CI for PR #50 was blocked before any runner step started:

- CI run `28644354366`
- `Frontend` and `Rust` both failed with the check-run annotation:
  - `The job was not started because recent account payments have failed or your spending limit needs to be increased. Please check the 'Billing & plans' section in your settings`
- `Tauri Smoke` was skipped because its dependencies never started

That is an external-state exception, not a repo regression. The local validation above is the authoritative Sprint 51 signal until GitHub billing is restored.

## Follow-On

Sprint 52 remains the committed closeout slice for the current post-polish lane. The roadmap now also records the candidate Sprint 53 through Sprint 56 continuation scopes so the repo does not stop at an empty boundary after the contributor-starter kit lands.
