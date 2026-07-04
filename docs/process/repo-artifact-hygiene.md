# Repo Artifact Hygiene

Sprint 69 adds one repo-owned cleanup route for generated artifact directories inside the checkout. Use it when disk pressure or review clutter comes from repo-local evidence folders such as `artifacts/`, `release-downloads/`, `release-publish/`, `release-witness/`, or repo-root `.tmp-release-witness-*` directories. Do not treat it as a generic workspace-data or source-tree cleanup command.

## Purpose

This route exists to keep repo-local cleanup narrow and reviewable:

- report only known repo-owned generated artifact paths
- delete only those managed artifact paths, never arbitrary working-tree content
- preserve tracked content even when it appears under a managed path
- separate repo-local generated evidence cleanup from system temp cleanup and from portable workspace-state retention

If the pressure comes from `/tmp`, `/private/tmp`, or repeated `900project-*` verifier targets outside the repo root, use [Temp artifact hygiene](temp-artifact-hygiene.md) instead.

## Command

Run from the repo root:

```bash
npm run maintainer:artifact-hygiene
```

That prints one machine-readable JSON report describing the managed path families, discovered entries, reclaimable bytes, and any entries that were retained because Git still tracks content inside them.

To delete eligible repo-local generated artifacts:

```bash
npm run maintainer:artifact-hygiene -- --delete
```

## Managed Surface

The command inspects only these repo-owned generated paths:

- immediate children under `artifacts/`
- `release-downloads/`
- `release-publish/`
- `release-witness/`
- repo-root directories whose names begin with `.tmp-release-witness-`

It does not:

- accept arbitrary delete roots from CLI arguments
- remove tracked source files or tracked docs
- touch `.900project/`, `workspace-data/`, `src/`, `src-tauri/`, or other runtime/product state
- widen into generic package-manager cache, editor cache, or OS cleanup

## Tracked-Content Boundary

This route is intentionally conservative:

- entries with tracked Git content are reported but never deleted
- the JSON report marks those entries with `skipReason: "tracked-content"`
- if a generated path unexpectedly becomes tracked, fix the ownership or ignore policy before using cleanup as a workaround

## When To Use This Route

- repo-local generated evidence folders are consuming space and the maintainer needs one bounded cleanup path
- release rehearsal or review-dossier work left behind `release-downloads/`, `release-publish/`, or `release-witness/`
- review-oriented maintainer artifacts under `artifacts/` are no longer needed after handoff
- release-witness tests or local release review left repo-root `.tmp-release-witness-*` directories behind

## Output Contract

The JSON output records:

- `mode`
  - `report` or `delete`
- `policy`
  - managed artifact roots, repo-root temp prefixes, and the tracked-content retention rule
- `summary`
  - discovered, eligible, deleted, and tracked-content-skipped counts and bytes
- `entries`
  - one row per managed repo artifact with relative path, family, byte size, tracked-content status, and delete eligibility

## Validation

Focused command-level coverage lives in:

```bash
node --test scripts/maintainers/repo-artifact-hygiene.test.js
```

The broader validation path is:

- focused command contract: `npm run maintainer:artifact-hygiene`
- focused test coverage: `node --test scripts/maintainers/repo-artifact-hygiene.test.js`
- maintainer suite: `npm run test:maintainers`
- baseline repo verifier: `./scripts/verify-local.sh`
