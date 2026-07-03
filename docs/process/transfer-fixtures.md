# Transfer Fixtures

Sprint 40 adds a repo-owned transfer fixture library for contributors who need to reproduce import, attachment-review, and repair behavior without private archives or chat history.

## Entry Points

From the repository root:

```bash
pnpm run fixtures:transfer:refresh
pnpm run fixtures:transfer:smoke
```

If package-runner behavior is noisy in the current environment, use the Rust entrypoint directly:

```bash
cargo run --manifest-path src-tauri/Cargo.toml --bin transfer-fixtures -- refresh --force
cargo run --manifest-path src-tauri/Cargo.toml --bin transfer-fixtures -- smoke
```

The default output root is `artifacts/transfer-fixtures/`.

## Fixture Catalog

The generated catalog lives at `artifacts/transfer-fixtures/catalog.json` and currently materializes three public cases:

1. `roundtrip-basic`
   - One project, one task, one time entry, and one local text attachment.
   - Purpose: prove bundle export/import round-trip behavior with no conflicts.
2. `attachment-conflict-review`
   - A reviewed attachment edit conflict where local and incoming task placement diverge.
   - Purpose: reproduce import review plus local and incoming attachment preview flows.
3. `stale-attachment-repair`
   - A workspace where a live attachment still points at a deleted task until it is reassigned.
   - Purpose: exercise the post-import repair flow from Sprint 21 without rebuilding the scenario manually.

Each fixture directory contains a `scenario.json` file with the exact IDs and expected counts used by the smoke command.

## Generated Workspace Shape

Workspace fixtures are self-contained as a pair:

- `<name>.workspace.sqlite`
- `<name>.workspace.sqlite.attachments/`

If you copy a fixture workspace elsewhere, copy both paths together. Attachment previews and open/reveal flows depend on the sibling attachment store.

## Smoke Contract

`pnpm run fixtures:transfer:smoke` validates the current generated fixture library end to end:

- `roundtrip-basic`
  - previews the local attachment
  - imports the bundle into a fresh empty workspace
  - checks task, attachment, and time-entry counts
- `attachment-conflict-review`
  - re-imports the generated bundle into the local review workspace
  - checks that the expected attachment conflict is returned
  - previews both the local attachment and the incoming bundle attachment
- `stale-attachment-repair`
  - stages the workspace into a temp copy
  - confirms the attachment starts in a stale deleted-task state
  - reassigns it to the generated fallback task and checks the repaired task title

## Refresh Rules

- Treat the generator as the source of truth. Do not hand-edit generated `artifacts/transfer-fixtures/` files.
- When the import/export contract changes, regenerate the library and rerun the smoke command in the same sprint.
- If a new maintainer needs another public transfer scenario, add it through the Rust fixture generator first so the smoke path and the catalog stay aligned.
