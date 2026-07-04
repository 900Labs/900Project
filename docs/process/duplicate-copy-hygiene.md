# Duplicate Copy Hygiene

Sprint 71 adds one repo-owned route for suspicious untracked duplicate-copy files such as `* 2.*` and `* 3.*` that shadow tracked source, docs, or script files inside the checkout. Use it when stale Finder-style copies or manual duplicate snapshots may be polluting the working tree. Do not treat it as a generic file-deletion command.

## Purpose

This route exists to keep source-tree cleanup narrow and reviewable:

- report only untracked duplicate-copy files that shadow tracked repo content
- classify each copy as `identical` or `divergent` against the tracked canonical file
- delete only identical copies by default
- require an explicit follow-up flag before deleting divergent copies that need human review first

If the clutter is generated evidence or release directories under `artifacts/`, `release-downloads/`, `release-publish/`, `release-witness/`, or repo-root `.tmp-release-witness-*`, use [Repo artifact hygiene](repo-artifact-hygiene.md) instead. If the pressure comes from repo-prefixed temp directories under the system temp roots, use [Temp artifact hygiene](temp-artifact-hygiene.md) instead.

## Command

Run from the repo root:

```bash
npm run maintainer:duplicate-copy-hygiene
```

That prints one machine-readable JSON report and exits non-zero when suspicious duplicate-copy files still exist.

To delete identical copies only:

```bash
npm run maintainer:duplicate-copy-hygiene -- --delete
```

To delete divergent copies only after you have compared them and confirmed that they are stale:

```bash
npm run maintainer:duplicate-copy-hygiene -- --delete --include-divergent
```

## Managed Surface

The command inspects only untracked files that meet all of these rules:

- their names match the reviewed duplicate-copy suffixes `* 2.*` or `* 3.*`
- the canonical sibling without that suffix exists in the working tree
- the canonical sibling is tracked by Git

It does not:

- accept arbitrary delete roots from CLI arguments
- delete tracked files
- delete untracked files that do not shadow tracked repo content
- widen into repo-local artifact cleanup, temp-root cleanup, or workspace-data cleanup

## Comparison Boundary

This route is intentionally explicit:

- `identical` means the duplicate copy and tracked canonical file have matching bytes and matching SHA-256 digests
- `divergent` means the duplicate copy differs from the tracked canonical file and should be reviewed before deletion
- report mode exits non-zero whenever suspicious copies remain, so `./scripts/verify-local.sh` can treat them as repo-state regressions instead of baseline noise

## When To Use This Route

- `git status --short --branch` shows suspicious untracked `* 2.*` or `* 3.*` files
- a maintainer suspects Finder-style copies or stale manual snapshots are shadowing tracked docs, scripts, or source files
- `./scripts/verify-local.sh` should prove that no stale duplicate copies remain in the checkout before higher-level validation claims are trusted

## Output Contract

The JSON output records:

- `mode`
  - `report` or `delete`
- `policy`
  - tracked-canonical requirement, managed suffixes, and delete-mode rules
- `summary`
  - discovered, identical, divergent, review-required, eligible, deleted, and remaining counts and bytes
- `entries`
  - one row per suspicious duplicate copy with candidate path, canonical path, byte counts, SHA-256 digests, comparison result, and delete action

## Validation

Focused command-level coverage lives in:

```bash
node --test scripts/maintainers/duplicate-copy-hygiene.test.js
```

The broader validation path is:

- focused command contract: `npm run maintainer:duplicate-copy-hygiene`
- focused test coverage: `node --test scripts/maintainers/duplicate-copy-hygiene.test.js`
- maintainer suite: `npm run test:maintainers`
- baseline repo verifier: `./scripts/verify-local.sh`
