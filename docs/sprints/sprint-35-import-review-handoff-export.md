# Sprint 35: Import Review Handoff Export

## Goal

Let maintainers hand off an in-progress import review without screenshots by exporting the reviewed selection set, strategy summary, and reviewed conflict fingerprint metadata from the same shell state that already drives the retry payload.

## What Changed

- Added a maintainer-facing import-review handoff surface that keeps the handoff summary visible inside the shell instead of burying it behind a second temporary review flow.
- Added a backend-owned JSON export path so reviewed import decisions can be saved to disk without widening the shell into a generic file writer.
- Kept the handoff artifact derived from the same explicit reviewed conflict payload and per-conflict selections already used for retry, preserving the existing merge contract.
- Kept the exported JSON intentionally narrow:
  - project identity
  - import summary counts
  - stable selected-strategy summary
  - exact selected per-conflict resolutions with display name, reason, versions, and change-log IDs
- Updated roadmap and architecture docs so future contributors can extend the remaining post-v1.1 polish lane without relying on private chat history.

## Validation

- `./node_modules/.bin/vitest run src/lib/import-resolutions.test.ts src/lib/file-dialog.test.ts src/lib/i18n.test.ts`
- `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json`
- `cargo fmt --check --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-cargo-check cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml`
- `gh run watch 28612046873 --exit-status`
- `CARGO_TARGET_DIR=/tmp/900project-verify-sprint35 ./scripts/verify-local.sh`
- `git diff --check`

## Notes

- The handoff export is a maintainer ergonomics layer on top of the existing import-review contract. It does not add backend review sessions, alternate retry payloads, or partial-write merge behavior.
- Export content should stay narrow and auditable:
  - explicit per-conflict retry selections
  - reviewed local and incoming version/change-log identifiers
  - stable strategy summary
  - lightweight human-readable conflict identifiers
- Export content should not widen into full diff archives, attachment preview blobs, or generic bundle inspection payloads.

## Follow-on Work

- Sprint 36 uses the same maintainability philosophy on the release path by capturing one reproducible notarized macOS release run and its operator evidence.
- Future import-review polish should keep summary and handoff behavior derived from the same explicit selection map rather than creating hidden temporary state.
