#!/bin/zsh
set -euo pipefail

if [[ -z "${CARGO_TARGET_DIR:-}" ]]; then
  export CARGO_TARGET_DIR="${TMPDIR:-/tmp}/900project-verify-${$}"
fi

frontend_runner() {
  case "${VERIFY_FRONTEND_RUNNER:-pnpm}" in
    pnpm)
      if command -v pnpm >/dev/null 2>&1; then
        pnpm run "$1"
      else
        echo "pnpm not found locally; falling back to npm for this environment"
        npm run "$1"
      fi
      ;;
    npm)
      npm run "$1"
      ;;
    npm-exec)
      case "$1" in
        check) npm exec -- svelte-check --tsconfig ./tsconfig.json ;;
        lint) npm exec -- eslint src/lib src/main.ts vite.config.ts vitest.config.ts playwright.config.ts eslint.config.js ;;
        test) npm exec -- vitest run ;;
        build) npm exec -- vite build ;;
        *)
          echo "unsupported frontend task for VERIFY_FRONTEND_RUNNER=npm-exec: $1" >&2
          return 1
          ;;
      esac
      ;;
    *)
      echo "unsupported VERIFY_FRONTEND_RUNNER value: ${VERIFY_FRONTEND_RUNNER}" >&2
      return 1
      ;;
  esac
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
