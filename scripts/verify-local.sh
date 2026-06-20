#!/bin/zsh
set -euo pipefail

if [[ -z "${CARGO_TARGET_DIR:-}" ]]; then
  export CARGO_TARGET_DIR="${TMPDIR:-/tmp}/900project-verify-${$}"
fi

frontend_runner() {
  if command -v pnpm >/dev/null 2>&1; then
    pnpm run "$1"
  else
    echo "pnpm not found locally; falling back to npm for this environment"
    npm run "$1"
  fi
}

echo "==> Frontend checks"
frontend_runner check
frontend_runner lint
frontend_runner test
frontend_runner build

echo "==> Rust checks"
cargo fmt --check --manifest-path src-tauri/Cargo.toml
cargo check --manifest-path src-tauri/Cargo.toml
cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml
