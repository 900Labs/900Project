#!/bin/zsh
set -euo pipefail

echo "==> Frontend checks"
npm run check
npm run lint
npm run test
npm run build

echo "==> Rust checks"
cargo fmt --check --manifest-path src-tauri/Cargo.toml
cargo check --manifest-path src-tauri/Cargo.toml
cargo test --manifest-path src-tauri/Cargo.toml
