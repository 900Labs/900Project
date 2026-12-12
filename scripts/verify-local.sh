#!/bin/zsh
set -euo pipefail

if [[ -z "${CARGO_TARGET_DIR:-}" ]]; then
  export CARGO_TARGET_DIR="${TMPDIR:-/tmp}/900project-verify-${$}"
  AUTO_CREATED_CARGO_TARGET_DIR=1
else
  AUTO_CREATED_CARGO_TARGET_DIR=0
fi

cleanup_auto_created_cargo_target_dir() {
  if [[ "${AUTO_CREATED_CARGO_TARGET_DIR}" -ne 1 ]]; then
    return
  fi

  if [[ "${VERIFY_KEEP_CARGO_TARGET_DIR:-0}" == "1" ]]; then
    return
  fi

  if [[ -z "${CARGO_TARGET_DIR:-}" ]]; then
    return
  fi

  if [[ "${CARGO_TARGET_DIR}" != *"/900project-verify-"* ]]; then
    return
  fi

  if [[ -d "${CARGO_TARGET_DIR}" ]]; then
    rm -rf "${CARGO_TARGET_DIR}"
  fi
}

trap cleanup_auto_created_cargo_target_dir EXIT

pinned_pnpm_script() {
  node <<'NODE'
const fs = require('node:fs');
const path = require('node:path');

const manifest = JSON.parse(fs.readFileSync('package.json', 'utf8'));
const match = /^pnpm@(.+)$/.exec(manifest.packageManager || '');
if (!match) {
  process.exit(1);
}

const root = path.join(
  process.env.HOME || '',
  'Library/pnpm/store/v11/links/@/pnpm',
  match[1]
);
if (!fs.existsSync(root)) {
  process.exit(1);
}

for (const entry of fs.readdirSync(root)) {
  const candidate = path.join(root, entry, 'node_modules/pnpm/bin/pnpm.cjs');
  if (fs.existsSync(candidate)) {
    console.log(candidate);
    process.exit(0);
  }
}

process.exit(1);
NODE
}

run_pnpm_script() {
  local task="$1"
  local pinned

  if [[ -n "${VERIFY_PNPM_SCRIPT:-}" ]]; then
    node "${VERIFY_PNPM_SCRIPT}" run "${task}"
    return
  fi

  if pinned="$(pinned_pnpm_script)"; then
    node "${pinned}" run "${task}"
    return
  fi

  if command -v pnpm >/dev/null 2>&1; then
    pnpm run "${task}"
  else
    echo "pnpm not found locally; falling back to npm for this environment"
    npm run "${task}"
  fi
}

run_local_bin_task() {
  case "$1" in
    check) ./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json ;;
    lint) ./node_modules/.bin/eslint src/lib src/main.ts vite.config.ts vitest.config.ts playwright.config.ts eslint.config.js scripts/*.js scripts/installer-check/*.mjs scripts/release/*.js scripts/maintainers/*.js scripts/contributors/*.js ;;
    test)
      ./node_modules/.bin/vitest run
      node --test scripts/e2e-config.test.js scripts/public-safe-artifacts.test.js scripts/release/native-bundle-identity.test.js scripts/release/release-artifacts.test.js scripts/release/release-verification.test.js scripts/release/release-evidence-ledger.test.js scripts/release/release-publish-assets.test.js scripts/release/release-boundary-regressions.test.js scripts/release/release-witness-pack.test.js scripts/release/release-candidate-preflight.test.js scripts/release/installer-verification.test.js scripts/maintainers/rotation-drill.test.js scripts/maintainers/issue-reproduction-kit.test.js scripts/maintainers/evidence-freshness.test.js scripts/maintainers/recovery-incident-fixtures.test.js scripts/maintainers/durability-stewardship.test.js scripts/maintainers/temp-artifact-hygiene.test.js scripts/maintainers/repo-artifact-hygiene.test.js scripts/maintainers/duplicate-copy-hygiene.test.js scripts/maintainers/validation-receipts.test.js scripts/maintainers/fixture-provenance-ledger.test.js scripts/maintainers/review-dossier-pack.test.js scripts/contributors/starter-kit.test.js scripts/contributors/validation-sandbox.test.js
      ;;
    build) ./node_modules/.bin/vite build ;;
    *)
      echo "unsupported frontend task for VERIFY_FRONTEND_RUNNER=local-bin: $1" >&2
      return 1
      ;;
  esac
}

frontend_runner() {
  case "${VERIFY_FRONTEND_RUNNER:-local-bin}" in
    local-bin)
      run_local_bin_task "$1"
      ;;
    pnpm)
      run_pnpm_script "$1"
      ;;
    npm)
      npm run "$1"
      ;;
    npm-exec)
      case "$1" in
        check) npm exec -- svelte-check --tsconfig ./tsconfig.json ;;
        lint) npm exec -- eslint src/lib src/main.ts vite.config.ts vitest.config.ts playwright.config.ts eslint.config.js scripts/*.js scripts/installer-check/*.mjs scripts/release/*.js scripts/maintainers/*.js scripts/contributors/*.js ;;
        test)
          npm exec -- vitest run
          node --test scripts/e2e-config.test.js scripts/public-safe-artifacts.test.js scripts/release/native-bundle-identity.test.js scripts/release/release-artifacts.test.js scripts/release/release-verification.test.js scripts/release/release-evidence-ledger.test.js scripts/release/release-publish-assets.test.js scripts/release/release-boundary-regressions.test.js scripts/release/release-witness-pack.test.js scripts/release/release-candidate-preflight.test.js scripts/release/installer-verification.test.js scripts/maintainers/rotation-drill.test.js scripts/maintainers/issue-reproduction-kit.test.js scripts/maintainers/evidence-freshness.test.js scripts/maintainers/recovery-incident-fixtures.test.js scripts/maintainers/durability-stewardship.test.js scripts/maintainers/temp-artifact-hygiene.test.js scripts/maintainers/repo-artifact-hygiene.test.js scripts/maintainers/duplicate-copy-hygiene.test.js scripts/maintainers/validation-receipts.test.js scripts/maintainers/fixture-provenance-ledger.test.js scripts/maintainers/review-dossier-pack.test.js scripts/contributors/starter-kit.test.js scripts/contributors/validation-sandbox.test.js
          ;;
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

echo "==> Repo hygiene"
npm run --silent maintainer:duplicate-copy-hygiene

echo "==> Rust checks"
cargo fmt --check --manifest-path src-tauri/Cargo.toml
cargo check --manifest-path src-tauri/Cargo.toml
cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml
