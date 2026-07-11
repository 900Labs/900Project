# Audit Hardening Boundaries

Sprint 77 turns several implicit safety assumptions into maintained code contracts.

## Session Authorization

App-lock checks are operation-wide. Protected workspace and import-preview operations hold a shared session guard for their entire database, context, preview, open, or reveal action. Lock, unlock, reconfiguration, and workspace replacement take the exclusive side of that guard. Reconfiguring or disabling an enabled lock requires proof of the current PIN, and `app_lock.*` settings are inaccessible through the generic settings API.

## Portable Input

`.900proj` reads are bounded before ZIP central-directory parsing and during every expanded read. Import validates archive inventory, project ownership, record relationships, domain values, history identity, versions, timestamps, tombstones, and target collisions before merge writes. Attachment bytes are staged and published with rollback around the SQL transaction.

Export reads one SQLite snapshot. Recurring rules, referenced global labels, referenced members, and merge-supported tombstones are portable in schema 6.

## Preview and WebView

Rust classifies previews and emits PDF data URLs only as `application/pdf`. Explicit MIME disagreement and active image types fail closed. Svelte renders every PDF through `PdfPreviewFrame`, whose single iframe sink has an empty sandbox. The CSP allows `data:` frames only for this boundary and otherwise denies objects, base URIs, forms, and ancestors.

## Release and Public Evidence

Release and evidence tools reject overlapping or symlinked roots, build into sibling temporary directories, verify exact inventories and digests, scan public text output, and atomically replace prior output. Public packagers use path-specific schemas; they do not trust `public_safe` flags, raw support bundles, raw snapshots, or ledger-directed arbitrary paths.

Tauri's `mainBinaryName` is pinned to `nine-hundred-project`. macOS release staging refuses an app whose `Info.plist` or `Contents/MacOS` executable disagrees.

## Source Layout

- `src/lib/PdfPreviewFrame.svelte` owns the iframe security sink.
- `src/lib/i18n.ts` is the stable facade; locale/static tables live under `src/lib/i18n/`.
- `src-tauri/src/db/bundle_archive.rs` owns low-level ZIP limits, EOCD parsing, path validation, and bounded reads; `db/mod.rs` retains semantic validation and transactional merge behavior.
