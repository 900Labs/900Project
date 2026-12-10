# Security Audit Remediation — August 2026

This is a maintainer-facing summary of the August 2026 follow-up security audit on top of the Sprint 77 audit-remediation base (branch `audit-remediation-followup`). It records the findings that were remediated in this pass and points at the structural hardening that was already landed.

## Remediated in this pass

### Restrictive Content Security Policy

The Tauri webview runs under an explicit, restrictive CSP defined in `src-tauri/tauri.conf.json`. It denies by default, allows only `self` for script and connect sources, scopes images to the asset protocol plus `blob:`/`data:`, restricts PDF previews to sandboxed `data:` frames, and forbids plugins, external objects, base-uri, forms, and framing. This CSP was integrated with the Sprint 77 base and is carried forward unchanged here.

### App-lock PIN hardening

The workspace app lock previously hashed the PIN with a single unsalted SHA-256 in the frontend and stored that digest, then verified candidates with a non-constant-time comparison.

The redesign moves all PIN handling into Rust:

- The frontend now sends the raw PIN over local in-process Tauri IPC; no hashing happens in JavaScript, and the plaintext PIN is never persisted.
- `configure_app_lock` generates a 16-byte random salt from `Uuid::new_v4()`, derives the stored value with a salted, iterated SHA-256 (100,000 iterations, reusing the existing `sha2` and `uuid` crates), and stores the formatted string `"{iterations}${salt_hex}${hash_hex}"` under the persisted `app_settings` key `app_lock.pin_hash`.
- `verify_app_lock_pin` parses the stored format, recomputes the hash from the candidate PIN plus the stored salt and iteration count, and compares digests with a constant-time equality function (`constant_time_eq`) that XORs and accumulates every byte without short-circuiting.
- The persisted key name `app_lock.pin_hash` is unchanged; only its value format changed.

The public v0.1.0 app stored unsalted SHA-256 digests. The first successful unlock with a v0.1.0 PIN replaces its digest with the salted format in the workspace database. A wrong PIN leaves the stored digest unchanged.

### Dependency floor alignment

The Cargo dependency floors were aligned to current patch lines without changing any features or any other dependencies:

- `tauri`: `2.3.1` → `2.10`
- `chrono`: `0.4.42` → `0.4.44`

### Locale label accents

The visible locale display labels in `src/lib/i18n/types.ts` were corrected to use proper accents (`Français`, `Español`).

## Structural hardening carried from the Sprint 77 base

The following splits and centralization were already landed by the Sprint 77 audit-remediation integration and remain in place:

- `src-tauri/src/db/bundle_archive.rs` — archive parsing and ZIP-bound enforcement split out of the main database module, with explicit byte and entry-count limits applied before allocation.
- `src/lib/i18n/` — internationalization data split into focused modules (`messages`, `labels`, `conflicts`, `templates`, `types`) instead of a single monolithic file.
- `src/lib/PdfPreviewFrame.svelte` — the iframe/PDF preview boundary centralized into one component so the sandboxing rules live in one audited place.

## Support-bundle privacy boundary

Support bundles remain a deliberately narrow diagnostic artifact. `list_app_settings` excludes all `app_lock.*` keys, and `summarize_support_settings` includes only the `locale` setting, listing every other key (including `app_lock.pin_hash`) only under `redacted_keys`. Neither the plaintext PIN nor the salted hash is ever serialized into a support bundle.

## Validation

The changes were validated end to end with `./scripts/verify-local.sh`, which runs ESLint, `svelte-check`, Vitest, the Node tooling tests, the Vite production build, repo hygiene checks, `cargo fmt --check`, `cargo check`, and `cargo test`.
