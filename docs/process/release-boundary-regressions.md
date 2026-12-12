# Release Boundary Regressions

Sprint 47 adds one repo-owned boundary regression command:

```bash
npm run release:boundary
```

The command always prints one machine-readable JSON report to stdout. The process exits non-zero when a maintained capability or secret boundary drifts.

The report is repo-owned machine-readable evidence, not decorative console copy. The focused command test parses the CLI output as JSON, and maintainer follow-up should preserve that contract.

## Exact Validation Path

Run the boundary pack directly when the question is specifically about Sprint 47 trust boundaries:

```bash
npm run release:boundary
```

Use the focused test when you are changing the command itself or tightening the maintained contract:

```bash
node --test scripts/release/release-boundary-regressions.test.js
```

The broader validation paths also carry this contract:

- `npm run test:release`
- `./scripts/verify-local.sh`

The expected CLI shape is one JSON object on stdout on both success and failure with:

- top-level `status`
- per-check entries under `checks`
- the audited repo surface under `checkedFiles`

## What It Proves

- The default Tauri capability remains intentionally narrow:
  - `src-tauri/capabilities/default.json` still grants only `core:default` and `dialog:default`
  - `src-tauri/tauri.conf.json` still binds the shell to the single `default` capability
  - `src-tauri/src/lib.rs` still initializes only the reviewed dialog and updater plugins
  - frontend and Rust dependency surfaces still avoid generic filesystem, shell, process, opener, CLI, or store plugins
- Updater-disabled build gating stays explicit through the real build path:
  - unsigned or dev-style builds do not load updater config or child-process signing env
  - signed builds without an endpoint source fail before spawning Tauri
  - `windows-offline` stays updater-disabled even when `sign_updater=true`
- Runtime-side updater disabled reasons remain covered by the Rust updater tests and the broader `./scripts/verify-local.sh` path; the Sprint 47 command is specifically the build-path boundary check.
- Release secrets stay scoped intentionally:
  - Apple signing and notarization inputs remain confined to the notarized macOS workflow steps for both `macos` and `macos-intel`
  - updater signing/runtime env stays confined to updater-enabled workflow steps
  - the GitHub release publish token stays confined to the final upload step
  - workflow `run: node scripts/...` commands still point at scripts that exist in the repo, including `scripts/release/release-publish-assets.js`
  - child-process env passed to Tauri strips secrets and updater config from unrelated build variants
  - notarized Apple Silicon and Intel macOS child builds materialize `APPLE_API_KEY_CONTENT` into a temp `APPLE_API_KEY_PATH` and never pass the raw key content through to Tauri
- Workflow inspection uses parsed YAML rather than line regexes. Effective environment values include workflow, job, and step inheritance; secret detection covers dot and bracket context syntax.
- Node script discovery covers inline and block scalar commands, quoting, continuations, subshells, brace groups, `env`, `command`, `exec`, `builtin`, and value-taking Node options.
- Production CSP is exact. Development CSP is the same policy plus only the bounded Vite HTTP/WebSocket connect endpoints.
- Tauri `mainBinaryName` and Cargo `default-run` must match the Cargo package name. Declare the desktop `[[bin]]` first with the implicit `src/main.rs` path and keep Cargo discovery of the tools under `src/bin/`. After a Tauri update, verify the packaged executable and run the installer checks.
- The repo still avoids generic Tauri shell/filesystem/process/opener/store/CLI plugin surfaces it does not need.

## Expected Fail Conditions

The command should fail when any of these drift:

- a new Tauri capability permission such as `fs:*`, `shell:*`, `process:*`, or `opener:*`
- a new generic Tauri plugin package or runtime init in the app shell
- the release workflow references a missing repo script path
- the standard or offline release workflow steps gain updater signing env
- a non-notarized workflow step gains Apple signing or notarization env
- a non-upload publish step gains `GH_TOKEN`
- a non-updater child build still receives `TAURI_SIGNING_PRIVATE_KEY`, `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, updater public key, or updater endpoints
- a notarized child build starts passing raw `APPLE_API_KEY_CONTENT` instead of a temp `APPLE_API_KEY_PATH`
- a signed updater build no longer fails when both `NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS` and `GITHUB_REPOSITORY` are absent
- the offline Windows variant starts loading updater config or stops using the offline WebView2 config
- production or development CSP gains wildcards, unsafe script evaluation, remote frames/assets, or loses the deny directives
- workflow-level or job-level secret inheritance reaches an unauthorized step
- a quoted, continued, wrapped, or option-prefixed Node command references a missing repo script
- Tauri `mainBinaryName` or Cargo `default-run` is missing or names an auxiliary tool, or the explicit desktop `[[bin]]` is missing or overrides the source path

## Focused Test Coverage

Run the dedicated boundary-pack tests with:

```bash
node --test scripts/release/release-boundary-regressions.test.js
```

The release-script suite also carries these tests through:

```bash
npm run test:release
```
