# Performance Gates

Sprint 42 adds a repo-owned performance harness so scale claims are backed by fixture-driven reports instead of screenshots or anecdotal "felt fast" notes.

## Entry Points

From the repository root:

```bash
npm run performance:gates:refresh
npm run performance:gates:run
```

The current `performance:gates:run` package script refreshes the fixture library first, then runs the report path, so maintainers can use it as a one-command rerun on a healthy machine.

If a maintainer wants to bypass the package runner, the direct Rust entrypoint is:

```bash
cargo run --manifest-path src-tauri/Cargo.toml --bin performance-gates -- refresh --force
cargo run --manifest-path src-tauri/Cargo.toml --bin performance-gates -- run
```

## Generated Artifacts

The harness writes ignored artifacts under `artifacts/performance-gates/`:

- `catalog.json`
  - generated fixture inventory and scenario paths
- `report.json`
  - machine-readable output for the latest gate run
- `workspace-scale/`
  - a deterministic 1,008-task nested workspace with reusable attachment payloads
- `import-conflict-scale/`
  - a deterministic attachment-conflict transfer fixture with 48 reviewed conflicts
- `attachment-preview-scale/`
  - a preview sample that reuses the large workspace fixture and checks bounded local preview latency
- `export-scale/`
  - PDF, CSV, and `.900proj` export outputs for the large workspace

Treat the generator as the source of truth. Do not hand-edit `artifacts/performance-gates/`.

## Current Gates

`report.json` currently covers four categories:

1. `workspace-scale`
   - verifies large-workspace counts
   - times backend workspace open plus startup maintenance, overview, project list, task list, task tree, and dashboard reads
2. `import-conflict-scale`
   - verifies expected reviewed attachment-conflict counts
   - times conflict generation plus one incoming-bundle preview on the reviewed import path
3. `attachment-preview-scale`
   - reuses sampled local attachments from the large workspace
   - times total preview runtime plus the slowest single preview on the existing bounded preview path
4. `export-scale`
   - verifies large-workspace PDF, CSV, and bundle exports
   - records output bytes so "export worked" is not reduced to a boolean

## Scope Boundary

These gates currently measure backend-owned data and export paths. They do not claim to measure full renderer paint, animation smoothness, or pointer-drag latency inside the live desktop shell.

That boundary is intentional:

- the current repo already treats Rust as the owner of performance-critical operations
- the fixture path is reproducible on maintainer machines without a fragile UI benchmark harness
- the resulting report still proves the core offline workspace, merge, preview, and export paths behave within explicit budgets

Future E2E or UI instrumentation can extend this, but it should add to the current evidence path rather than replace it with ad hoc local observations.

## Threshold Semantics

- `threshold_kind: "exact"` means the fixture is expected to reproduce a fixed count.
- `threshold_kind: "max"` means the measured runtime must stay at or below the threshold.
- `threshold_kind: "min"` means the generated artifact must stay at or above the threshold.

The current thresholds are deliberately generous enough for ordinary maintainer machines while still catching order-of-magnitude regressions.

## Maintainer Guidance

- Refresh the fixture library again whenever task/export/import contracts change materially.
- Run the gates again after large query, preview, export, or bundle changes even if the sprint is not formally "about performance."
- If a threshold changes, update this doc, `docs/process/local-validation.md`, the sprint note, and `LEARNINGS.md` in the same branch.
