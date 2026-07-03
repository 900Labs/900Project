# Sprint 47: Capability and Secret-Boundary Regression Pack

## Goal

Add one repeatable repo-owned command that makes capability widening, updater-boundary drift, and release-secret leakage obvious before they escape into release or maintainer tooling.

## Delivered

- Added the Sprint 47 boundary regression command:
  - `npm run release:boundary`
  - implementation: `scripts/release/release-boundary-regressions.js`
- Added focused command tests:
  - `scripts/release/release-boundary-regressions.test.js`
- Extended release-script coverage so the signing-key leak fix is directly tested in `scripts/release/release-artifacts.test.js`.
- Kept the real secret fix in the release path:
  - non-updater child builds now strip `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`
  - the workflow scopes updater signing env to updater-enabled steps and Apple signing env to notarized macOS steps
- Updated maintainer docs so the current contract is explicit:
  - capability baseline is `core:default` plus `dialog:default`
  - the boundary pack proves capability JSON, `tauri.conf.json`, runtime plugin init, dependency surface, updater build gating, workflow secret scope, child-build env scope, and forbidden generic Tauri plugin surfaces

## Exact Command

```bash
npm run release:boundary
```

What it proves:

- `src-tauri/capabilities/default.json` still grants only `core:default` and `dialog:default`
- `src-tauri/tauri.conf.json` still binds the shell to the single `default` capability
- `src-tauri/src/lib.rs` still initializes only the reviewed dialog and updater plugins
- updater build gating still holds for:
  - unsigned/dev-style builds with no updater config
  - signed updater builds with no explicit endpoints and no `GITHUB_REPOSITORY`
  - `windows-offline`
- release workflow steps and child Tauri build env stay scoped so updater signing material and Apple signing material do not leak into unrelated variants
- the publish token stays confined to the final release-upload step
- notarized macOS child builds convert `APPLE_API_KEY_CONTENT` into a temp `APPLE_API_KEY_PATH` instead of passing raw key content through to Tauri
- the repo still avoids generic filesystem, shell, process, opener, CLI, and store Tauri plugin surfaces

Exact validation path:

- focused command contract: `node --test scripts/release/release-boundary-regressions.test.js`
- release-script suite coverage: `npm run test:release`
- baseline verifier coverage: `./scripts/verify-local.sh`
- machine-readable maintainer evidence: `npm run release:boundary`

The CLI contract is intentionally automation-friendly: it prints one JSON object to stdout on both success and failure with top-level `status`, per-check `checks`, and `checkedFiles` listing the audited repo surface.

Runtime-side updater disabled reasons remain covered by the Rust updater tests and the broader baseline verifier. Sprint 47's command is specifically the build-path and release-boundary verifier.

Expected fail conditions:

- capability permissions widen past `core:default` plus `dialog:default`
- the shell starts initializing or depending on generic Tauri plugins it does not need
- updater signing/runtime env appears in standard or offline build steps or child builds
- Apple signing/notarization env appears outside the notarized macOS steps or child builds
- `GH_TOKEN` appears outside the final release-upload step
- notarized child builds start receiving raw `APPLE_API_KEY_CONTENT`
- signed updater builds stop failing when both `NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS` and `GITHUB_REPOSITORY` are absent
- `windows-offline` starts loading updater config or loses the offline WebView2 config

## Validation

- Passed: `node --test scripts/release/release-boundary-regressions.test.js`
- Passed: `node --test scripts/release/release-artifacts.test.js`
- Passed: `npm run release:boundary`
- Passed: `git diff --check`
- Blocked by machine disk pressure (`ENOSPC`): fresh `cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml updater -- --nocapture`
- Blocked by machine disk pressure (`ENOSPC`): `./scripts/verify-local.sh` after `svelte-check` completed with the pre-existing self-closing `iframe` warnings in `src/App.svelte`

## Follow-on Notes

- This sprint does not widen the app shell or add new maintainer authority. It makes the existing trust boundary auditable and repeatable.
- If a future sprint intentionally adds a new Tauri capability or plugin, update the boundary command, this sprint note, and the process docs in the same branch so the widening is explicit instead of accidental.
- The next boundary after Sprint 47 is Sprint 48's maintainer rotation drill and ops kit. That drill should consume the handoff pack, support bundle, integrity audit, compatibility matrix, and this boundary command rather than inventing a parallel validation path.
