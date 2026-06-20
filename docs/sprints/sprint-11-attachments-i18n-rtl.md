# Sprint 11: Attachments, Expanded i18n, and RTL

## Goal

Extend the v1.1 desktop shell with portable attachments, broader localization, RTL support, and additional sector templates without breaking the existing offline-first, bundle-portable architecture.

## Delivered

- Added a new `attachments` table and Rust command surface for:
  - `attachment_list`
  - `attachment_create`
  - `attachment_delete`
- Added a workspace-local content-addressed blob store rooted at `<workspace>.attachments/`.
- Added attachment bundle export/import support with deduplicated `attachments/<sha256>` archive entries.
- Extended bundle merge/import to restore attachment metadata and live blobs alongside existing project-domain records.
- Expanded the locale catalog from English/French to English, French, Spanish, Arabic, Swahili, and Hindi.
- Added RTL document and shell direction for Arabic plus logical CSS properties on shared layout surfaces.
- Localized task status labels, calendar event labels, template labels/descriptions, settings copy, and attachment workflow copy through shared locale helpers.
- Seeded new built-in templates for Construction, Agriculture, and Government workflows.
- Added backend regression coverage for content-addressed attachment deduplication and bundle round-tripping.
- Updated validation workflow guidance to use `cargo test --lib --bins --tests` for reliable local Rust closeout.

## Validation

- `cargo fmt --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-s11-check cargo check --manifest-path src-tauri/Cargo.toml`
- `CARGO_TARGET_DIR=/tmp/900project-s11-test cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml`

## Validation Exceptions

- `npm run check` printed the `svelte-check --tsconfig ./tsconfig.json` banner and then remained attached without diagnostics in the Codex desktop environment.
- `npm run test -- src/lib/i18n.test.ts` printed the `vitest run` banner and then remained attached without diagnostics in the same environment.
- `npm exec prettier -- --write ...` also remained attached without output in the same environment.
- Those three commands are documented as the same existing Codex-local Node stall family, not as confirmed repo failures. CI or a normal terminal should be treated as authoritative for frontend verification.

## Follow-on Work

- Add a native file picker or drag-and-drop attachment import flow on top of the current backend.
- Continue moving remaining long-tail English shell copy into the shared locale catalog.
- Add attachment preview/open flows once the desired desktop capability boundary is decided.
