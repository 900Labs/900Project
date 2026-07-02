# Sprint 38: Attachment Preview Depth and Fallback Diagnostics

## Goal

Reduce attachment-review ambiguity by broadening safe text-like preview coverage and making unsupported preview reasons clearer, without widening the existing preview boundary or the import-merge contract.

## Delivered

- Expanded backend preview classification for safe text-like attachment formats:
  - common config/data formats such as TOML, YAML, JSONL, NDJSON, and INI-style files
  - common markup and source-style files such as HTML, CSS, JS-family files, JSX/TSX, SQL, and shell scripts
  - explicit text-like MIME types, including JSON, XML, YAML, TOML, and JavaScript-family values
- Preserved the existing preview kind contract:
  - `image`
  - `pdf`
  - `text`
  - `unsupported`
- Kept the existing bounded preview limits:
  - binary inline preview still caps at 5 MB
  - text preview still reads only the first 128 KB
- Added clearer unsupported preview reasons for common non-inline classes:
  - office documents
  - archive files
  - audio or video files
- Moved shell-side reason handling behind a shared attachment helper so local attachment preview and import-conflict preview render the same localized guidance.
- Added localized copy for the new preview diagnostics across all shipped locales.
- Added architecture and roadmap updates plus a post-v1.1 execution plan so future maintainers can continue the remaining polish lane from repo docs alone.

## Validation

- Passed: `npx pnpm install --frozen-lockfile`
- Passed: `CARGO_TARGET_DIR=/tmp/900project-sprint38 ./scripts/verify-local.sh`
- Passed: `git diff --check`

## Validation Notes

- The local verification run completed in the healthy clone after installing dependencies.
- `svelte-check` and `vite build` still surface the pre-existing five self-closing `<iframe />` warnings in `src/App.svelte`. They were already documented before this sprint and were not introduced by Sprint 38.

## Follow-on Work

- Sprint 39 should focus on keyboard-first import review and accessibility without changing the reviewed conflict payload or adding backend review-session state.
- Future attachment preview work should keep the same rule from this sprint: broaden only through explicit safe classifications and reviewed diagnostics, not by adding generic file access or richer binary diff tooling.
