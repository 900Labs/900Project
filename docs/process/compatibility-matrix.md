# Compatibility Matrix

Sprint 46 adds a repo-owned compatibility matrix so maintainers can rerun one explicit path whenever workspace migrations or `.900proj` import/export logic changes.

## Command

Preferred command:

```bash
npm run compatibility:matrix:run
```

Direct Rust fallback:

```bash
cargo run --manifest-path src-tauri/Cargo.toml --bin compatibility-matrix -- run --force
```

The command rebuilds ignored artifacts under `artifacts/compatibility-matrix/` and writes one machine-readable `report.json`.

## What The Matrix Proves

Supported workspace schema upgrades are generated for every schema from `1` through the current schema (`6`).

Supported bundle imports:

- manifest `format_version` `1`
- bundle `schema_version` `1` through current schema `6`

Each supported case is a real generated fixture, not a fake `user_version` toggle on a current-schema database.

## Expected Unsupported Case

The matrix also carries one explicit expected-failure case:

- schema-1 workspaces that still contain rows in the placeholder `recurring_task_rules` table

That table shape was replaced in Sprint 9 and remained local-only. Sprint 46 now treats non-empty legacy rows as an explicit unsupported migration case and fails with a clear error instead of silently dropping those rows during migration.

## Downgrade Policy

The compatibility contract is forward-load only:

- current builds may open older supported workspaces
- current builds may import older supported `.900proj` bundles
- current builds do not promise downgrade export for older app builds

Do not infer downgrade support from the presence of lower schema fixtures. The matrix proves what the current app can still read, not what older builds can read back.

## Artifact Layout

The generated root currently includes:

- `report.json`
- `workspace-schema-v1/`
- `workspace-schema-v2/`
- `workspace-schema-v3/`
- `workspace-schema-v4/`
- `workspace-schema-v5/`
- `workspace-schema-v6/`
- `workspace-schema-v1-legacy-recurring-rules/`
- `bundle-schema-v1/`
- `bundle-schema-v2/`
- `bundle-schema-v3/`
- `bundle-schema-v4/`
- `bundle-schema-v5/`
- `bundle-schema-v6/`

Treat the generator and report as the maintained source of truth. Do not hand-edit the generated artifacts.
