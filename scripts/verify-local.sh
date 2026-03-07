#!/bin/zsh
set -euo pipefail

if [[ -z "${CARGO_TARGET_DIR:-}" ]]; then
  export CARGO_TARGET_DIR="${TMPDIR:-/tmp}/900project-verify-${$}"
fi

echo "==> Frontend checks"
npm run check
npm run lint
npm run test
npm run build

echo "==> Rust checks"
cargo fmt --check --manifest-path src-tauri/Cargo.toml
cargo check --manifest-path src-tauri/Cargo.toml
cargo test --manifest-path src-tauri/Cargo.toml
