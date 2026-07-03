# Sprint 43: Open-Source Maintainer Handoff Pack

## Goal

Consolidate the minimum repo-native maintainer handoff pack so a fresh maintainer can navigate architecture, choose validation entrypoints, follow the release decision tree, triage practical issues, and continue the next sprint without private chat history.

## Changes

- Added [maintainer handoff pack](../maintainers/handoff-pack.md) as the primary router for:
  - architecture and ownership entrypoints
  - validation entrypoints and evidence paths
  - release vs rollback decisions
  - continuity links into roadmap and sprint docs
- Added [issue triage guide](../maintainers/issue-triage.md) with symptom-driven playbooks that route maintainers toward the right docs, scripts, evidence, and stop conditions before opening a repo issue.
- Kept the pack link-heavy and repo-native instead of copying large process prose into a new document set.

## Validation

- Passed: `git diff --check -- README.md CONTRIBUTING.md LEARNINGS.md docs/architecture/repo-layout.md docs/process/sprint-workflow.md docs/roadmaps/post-v1.1-execution-plan.md docs/roadmaps/post-v1.1-implementation-map.md docs/roadmaps/post-v1.1-polish.md docs/maintainers/handoff-pack.md docs/maintainers/issue-triage.md docs/sprints/sprint-43-open-source-maintainer-handoff-pack.md`
- Checked: `rg -n "Sprint 42 is the active|Sprint 41 is complete and Sprint 42 is the active|Sprint 42 is the active post-v1.1 polish target|Early Bootstrap Note|currently in bootstrap" README.md CONTRIBUTING.md docs/roadmaps docs/process`
  - returned no matches, confirming the stale active-sprint and bootstrap copy was removed from the maintainer-facing docs touched in this sprint
- Passed: `rg -n "docs/maintainers/handoff-pack.md|docs/maintainers/issue-triage.md" README.md CONTRIBUTING.md docs/process/sprint-workflow.md docs/architecture/repo-layout.md docs/sprints/sprint-43-open-source-maintainer-handoff-pack.md`
  - confirmed the new maintainer entrypoints are now linked from the repo surfaces a fresh maintainer is expected to read first
- Attempted: `./scripts/verify-local.sh`

## Validation Notes

- This sprint is doc-only, so the primary repo signal is documentation accuracy, routing coverage, and status consistency rather than runtime behavior changes.
- On this machine, `./scripts/verify-local.sh` reached the existing baseline `svelte-check` warning state in `src/App.svelte` and then failed during Vitest setup with `ENOSPC` while writing under the default macOS temp directory.
- `df -h` at validation time showed roughly `117Mi` free on `/System/Volumes/Data`, so the blocked baseline script was treated as a local disk-pressure exception rather than as a Sprint 43 repo regression.
- If the maintainer entrypoint docs or routed commands change in a future sprint, update this pack and the owning process docs in the same branch.

## Next-Sprint Boundary

- Sprint 43 does not add new maintainer runtime powers, support-bundle outputs, or repair automation.
- The next continuation sprint should treat this pack as the documentation baseline, then add new maintainer surfaces only with matching scripts, fixtures, and sprint notes.
- For the current continuation lane after this pack, start from [Post-v1.1 additional scope plan](../roadmaps/post-v1.1-additional-scope-plan.md).

## Notes

- The pack is intentionally public-release-safe. It points maintainers at repo-owned artifacts and sanitized fixtures instead of private workspace content or machine-specific shell history.
- This sprint does not replace `LEARNINGS.md`, README routing, or process-doc maintenance; it gives future maintainers one stable entrypoint into the docs that already exist.
