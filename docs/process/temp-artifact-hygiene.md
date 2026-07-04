# Temp Artifact Hygiene

Sprint 68 adds one repo-owned temp-artifact hygiene route for `900project-*` verifier, sprint, review, and support artifacts that accumulate under the system temp roots. Use it when disk pressure or stale repo-prefixed temp directories are the likely problem. Do not treat it as a generic macOS or Linux cache cleaner.

## Purpose

This route exists to keep local machine troubleshooting narrow and repeatable:

- report only repo-owned temp artifacts that match the `900project-` prefix
- delete only those repo-owned artifacts, never generic caches or the working tree
- keep `./scripts/verify-local.sh` from leaving new auto-created Cargo targets behind by default
- preserve explicit `CARGO_TARGET_DIR` reuse when a maintainer intentionally wants to keep one known-good Rust target directory

If the cleanup target is repo-local generated evidence under `artifacts/`, `release-downloads/`, `release-publish/`, `release-witness/`, or repo-root `.tmp-release-witness-*`, use [Repo artifact hygiene](repo-artifact-hygiene.md) instead.

## Command

Run from the repo root:

```bash
npm run maintainer:temp-hygiene
```

That prints one machine-readable JSON report describing the scanned roots, matching entries, reclaimable bytes, and any entries skipped because they are still recent or match the current `CARGO_TARGET_DIR`.

To delete stale repo-prefixed temp artifacts:

```bash
npm run maintainer:temp-hygiene -- --delete
```

By default, delete mode keeps entries newer than `10` minutes and preserves the current `CARGO_TARGET_DIR` when it is set. To override the recency guard deliberately:

```bash
npm run maintainer:temp-hygiene -- --delete --include-recent --min-age-minutes 0
```

## Scan Boundary

The command scans only known temp roots:

- `$TMPDIR`
- the platform temp root from `os.tmpdir()`
- `/tmp`
- `/private/tmp`

Within those roots it inspects only immediate children whose names begin with `900project-`.

It does not:

- accept arbitrary delete roots from CLI arguments
- remove generic browser, npm, pnpm, or system cache directories
- touch files inside the repo checkout
- delete the current `CARGO_TARGET_DIR`

## `verify-local.sh` Interaction

When `./scripts/verify-local.sh` has to create its own isolated Cargo target, it now removes that auto-created `900project-verify-*` directory on exit.

That automatic cleanup is intentionally narrow:

- it applies only when `./scripts/verify-local.sh` created the target itself
- it does not remove an explicitly supplied `CARGO_TARGET_DIR`
- it can be disabled for one rerun with `VERIFY_KEEP_CARGO_TARGET_DIR=1`

To keep the auto-created target for a deliberate reuse or follow-up run:

```bash
VERIFY_KEEP_CARGO_TARGET_DIR=1 ./scripts/verify-local.sh
```

## When To Use This Route

- `./scripts/verify-local.sh` or focused Cargo checks fail with `No space left on device`
- repeated local verifier reruns leave behind large `900project-verify-*` targets
- maintainers need one public-safe JSON report that proves disk pressure came from repo-prefixed temp artifacts instead of product state
- issue triage needs to separate portable-state durability questions from one-machine temp-directory cleanup

## Output Contract

The JSON output records:

- `mode`
  - `report` or `delete`
- `policy`
  - artifact prefix, recency threshold, and the env vars that control protection or verifier retention
- `roots`
  - the temp roots that were considered
- `summary`
  - discovered, eligible, deleted, skipped-recent, and skipped-protected counts and bytes
- `entries`
  - one row per matching artifact with path, family, byte size, modified timestamp, age, and delete eligibility

## Validation

Focused command-level coverage lives in:

```bash
node --test scripts/maintainers/temp-artifact-hygiene.test.js
```

The broader validation path is:

- focused command contract: `npm run maintainer:temp-hygiene`
- focused test coverage: `node --test scripts/maintainers/temp-artifact-hygiene.test.js`
- maintainer suite: `npm run test:maintainers`
- baseline repo verifier: `./scripts/verify-local.sh`
