# Transfer Fixture Library

The public transfer fixtures for Sprint 40 are generated on demand instead of being checked in as opaque SQLite and ZIP blobs.

Use one of these entrypoints from the repository root:

```bash
pnpm run fixtures:transfer:refresh
pnpm run fixtures:transfer:smoke
```

The generator writes the actual fixture workspaces and bundles into `artifacts/transfer-fixtures/`, which stays out of git history. The source of truth is the Rust generator plus the process notes in [`docs/process/transfer-fixtures.md`](../../../docs/process/transfer-fixtures.md).
