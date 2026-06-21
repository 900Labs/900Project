# Local Validation

This document records the current local verification contract and the known environment-specific gotchas that contributors have already hit.

## Baseline Command

The baseline sprint closeout command is:

```bash
./scripts/verify-local.sh
```

If the Codex desktop environment stalls on `pnpm run ...` without diagnostics, the script now supports an explicit direct-binary fallback:

```bash
VERIFY_FRONTEND_RUNNER=npm-exec ./scripts/verify-local.sh
```

The script runs:

- `pnpm run check` when `pnpm` is available, otherwise `npm run check`
- `pnpm run lint` when `pnpm` is available, otherwise `npm run lint`
- `pnpm run test` when `pnpm` is available, otherwise `npm run test`
- `pnpm run build` when `pnpm` is available, otherwise `npm run build`
- `cargo fmt --check --manifest-path src-tauri/Cargo.toml`
- `cargo check --manifest-path src-tauri/Cargo.toml`
- `cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml`

With `VERIFY_FRONTEND_RUNNER=npm-exec`, the frontend half uses:

- `npm exec -- svelte-check --tsconfig ./tsconfig.json`
- `npm exec -- eslint src/lib src/main.ts vite.config.ts vitest.config.ts playwright.config.ts eslint.config.js`
- `npm exec -- vitest run`
- `npm exec -- vite build`

## Rust Validation Notes

- Rust validation can block on stale Cargo build-directory locks in this environment.
- The verification script now forces Rust checks into an isolated `CARGO_TARGET_DIR` per run to avoid unrelated lock contention.
- If you need to run commands manually, prefer setting `CARGO_TARGET_DIR` explicitly when there are other `cargo` sessions on the machine.

Example:

```bash
CARGO_TARGET_DIR=/tmp/900project-manual-check cargo check --manifest-path src-tauri/Cargo.toml
CARGO_TARGET_DIR=/tmp/900project-manual-check cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml
```

- In this environment, plain `cargo test --manifest-path src-tauri/Cargo.toml` reached a quiet `rustdoc --test` phase after the unit-test banner and did not return promptly. Use the explicit `--lib --bins --tests` form for reliable sprint closeout unless you are intentionally validating doc tests.

## Frontend Validation Notes

- The repo contract remains `pnpm`, and the repo now carries a committed `pnpm-lock.yaml` so CI and release workflows can use `--frozen-lockfile`.
- After any dependency-specifier change in `package.json`, rerun a frozen install path before pushing. `pnpm install --frozen-lockfile` will fail if the importer `specifier:` values in `pnpm-lock.yaml` still reflect the old range or pin, even when the resolved package version did not change.
- This machine did not initially have `pnpm` installed. Early bootstrap validation used `npm` without changing repo policy.
- If frontend validation appears to hang in the Codex desktop execution environment, rerun the same commands in a normal terminal session before treating the result as a code failure. This has occurred intermittently even for simple Node-based commands.
- Sprint 3 repeated the same behavior for `npm run build`, `npm run lint`, and `npm run test`, with timed subprocess runs printing only the command banner before stalling. Record that exact outcome in sprint notes when it happens.
- Sprint 8 repeated the pattern for `npm run test`, `npm run check`, Node-20 `npm run check`, targeted `npx eslint`, and single-file `npx vitest`. At that point the issue is broader than one script or one Node major version, so do not waste sprint closeout time pretending a local green run is available in this execution environment.
- Sprint 9 repeated the pattern again for `npm run check`, which printed only the `svelte-check --tsconfig ./tsconfig.json` startup banner before manual interruption. Treat that as the same known environment limitation, not as a new repo-specific failure, unless a normal terminal reproduces it.
- Sprint 10 repeated the same behavior for `npm exec tsc -- -p tsconfig.json --noEmit`, which stayed attached with no diagnostics until manual interruption. Record it as the same Codex-local Node stall family unless a normal terminal reproduces the hang.
- Sprint 11 repeated the same behavior for `npm run check`, `npm run test -- src/lib/i18n.test.ts`, and `npm exec prettier -- --write ...`, all of which printed their startup banner and then remained attached without diagnostics. Treat that as the same Codex-local Node stall family unless a normal terminal reproduces it.
- Sprint 12 confirmed a more reliable local fallback in the same environment: `npm exec -- svelte-check --tsconfig ./tsconfig.json`, `npm exec -- eslint ...`, `npm exec -- vitest run`, and `npm exec -- vite build` all returned cleanly while `pnpm run ...` still behaved inconsistently. Use `VERIFY_FRONTEND_RUNNER=npm-exec` instead of pretending the `pnpm run` path is the only local workflow.
- Sprint 13 hit a different post-repair variant: after replacing broken git metadata, `./scripts/verify-local.sh` stalled in the `pnpm run check` -> `svelte-check --tsconfig ./tsconfig.json` phase without diagnostics, `npm exec -- svelte-check --tsconfig ./tsconfig.json` failed with `ERR_INVALID_PACKAGE_CONFIG` inside the local `svelte-check` package, and both `npm exec -- vitest run src/lib/i18n.test.ts` and `npm exec -- vite build` hung again without diagnostics. Treat that as another local toolchain integrity problem first; rerun from a normal terminal and prefer CI before assuming the repo change itself is broken.
- Do not quietly remove or skip frontend validation from sprint closeout; record the behavior and keep the docs current if the environment constraint changes.

## Closeout Expectations

Before merging a sprint branch:

1. Run the baseline verification script.
2. Run any sprint-specific checks introduced by the sprint.
3. Update the relevant docs.
4. Add new learnings to `LEARNINGS.md`.
5. Record any validation exceptions explicitly in the sprint notes.
