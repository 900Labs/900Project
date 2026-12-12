#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

import {
  DEFAULT_EVIDENCE_CATEGORIES,
  ISSUE_KIT_FILE_NAME,
  ISSUE_SUMMARY_FILE_NAME,
  SUPPORT_BUNDLE_COPY_NAME
} from "./issue-reproduction-kit.js";
import {
  BOUNDARY_REPORT_OUTPUT_RELATIVE_PATH,
  GITHUB_RELEASE_SNAPSHOT_OUTPUT_RELATIVE_PATH,
  RELEASE_WITNESS_FILE_NAME
} from "../release/release-witness-pack.js";
import {
  DEFAULT_RECOVERY_DRILL_ROOT,
  DEFAULT_RECOVERY_INCIDENT_FIXTURE_OUTPUT_ROOT,
  RECOVERY_INCIDENT_FIXTURE_INCIDENTS_DIRECTORY,
  RECOVERY_INCIDENT_FIXTURE_PACK_FILE_NAME
} from "./recovery-incident-fixtures.js";
import {
  DEFAULT_FIXTURE_PROVENANCE_LEDGER_OUTPUT_PATH,
  FIXTURE_PROVENANCE_LEDGER_FORMAT_VERSION,
  FIXTURE_PROVENANCE_LEDGER_GUIDE_PATH
} from "./fixture-provenance-ledger.js";
import {
  REVIEW_DOSSIER_FILE_NAME,
  REVIEW_DOSSIER_GUIDE_PATH,
  REVIEW_DOSSIER_PACK_FORMAT_VERSION,
  REVIEW_DOSSIER_SUMMARY_FILE_NAME
} from "./review-dossier-pack.js";
import {
  VALIDATION_RECEIPT_FORMAT_VERSION,
  VALIDATION_RECEIPT_GUIDE_PATH
} from "./validation-receipts.js";
import {
  REPO_ARTIFACT_HYGIENE_GUIDE_PATH,
  REPO_ARTIFACT_ROOT,
  REPO_RELEASE_OUTPUT_ROOTS,
  REPO_ROOT_TEMP_PREFIXES
} from "./repo-artifact-hygiene.js";
import {
  DUPLICATE_COPY_HYGIENE_GUIDE_PATH,
  DUPLICATE_COPY_SUFFIXES
} from "./duplicate-copy-hygiene.js";
import {
  DEFAULT_MIN_AGE_MINUTES,
  TEMP_ARTIFACT_HYGIENE_GUIDE_PATH,
  VERIFY_KEEP_CARGO_TARGET_DIR_ENV_VAR
} from "./temp-artifact-hygiene.js";

const PACKAGE_JSON_PATH = "package.json";
const CURRENT_CONTINUATION = Object.freeze({
  finalProductSprint: 66,
  closeoutSprint: 67,
  remainingOrderedContinuation: "none",
  statusNotePath: "docs/sprints/sprint-67-final-closeout.md"
});
const STATUS_NOTE_PATH = CURRENT_CONTINUATION.statusNotePath;
const FINAL_PRODUCT_SPRINT_LABEL = `Sprint ${CURRENT_CONTINUATION.finalProductSprint}`;
const CLOSEOUT_SPRINT_LABEL = `Sprint ${CURRENT_CONTINUATION.closeoutSprint}`;
const REMAINING_ORDERED_CONTINUATION = CURRENT_CONTINUATION.remainingOrderedContinuation;
const NO_ACTIVE_CONTINUATION_LABEL = "There is no active continuation slice.";
const REMAINING_ORDERED_CONTINUATION_LABEL = `Remaining ordered continuation after ${CLOSEOUT_SPRINT_LABEL}: ${REMAINING_ORDERED_CONTINUATION}.`;
const FINAL_CLOSEOUT_STATUS_LINE = `Current status: ${FINAL_PRODUCT_SPRINT_LABEL} is complete as the final print-ready PDF-layout slice. ${CLOSEOUT_SPRINT_LABEL} is complete as the final closeout-status and drift-guard slice. ${NO_ACTIVE_CONTINUATION_LABEL} ${REMAINING_ORDERED_CONTINUATION_LABEL}`;
const EXECUTION_PLAN_CLOSEOUT_STATE_LINE = `Current closeout state: ${FINAL_PRODUCT_SPRINT_LABEL} is complete as the final print-ready PDF-layout slice. ${CLOSEOUT_SPRINT_LABEL} is complete as the final closeout-status and drift-guard slice. ${NO_ACTIVE_CONTINUATION_LABEL} ${REMAINING_ORDERED_CONTINUATION_LABEL}`;

const REQUIRED_TEXT_FILES = Object.freeze([
  "CODE_OF_CONDUCT.md",
  "GOVERNANCE.md",
  "LICENSE",
  "NOTICE",
  "SECURITY.md",
  "SUPPORT.md",
  ".gitignore",
  "README.md",
  "docs/contributors/validation-sandbox.md",
  "docs/maintainers/evidence-freshness.md",
  "docs/maintainers/handoff-pack.md",
  "docs/maintainers/ops-kit.md",
  "docs/maintainers/rotation-drill.md",
  "docs/maintainers/issue-reproduction-kits.md",
  "docs/process/local-validation.md",
  "docs/process/durability-stewardship.md",
  FIXTURE_PROVENANCE_LEDGER_GUIDE_PATH,
  DUPLICATE_COPY_HYGIENE_GUIDE_PATH,
  REPO_ARTIFACT_HYGIENE_GUIDE_PATH,
  "docs/process/release-boundary-regressions.md",
  "docs/process/release.md",
  "docs/process/release-rollback-drill.md",
  REVIEW_DOSSIER_GUIDE_PATH,
  TEMP_ARTIFACT_HYGIENE_GUIDE_PATH,
  VALIDATION_RECEIPT_GUIDE_PATH,
  "docs/process/release-witness-pack.md",
  "docs/process/recovery-durability-drill.md",
  "docs/process/recovery-incident-fixtures.md",
  "docs/architecture/print-ready-pdf-layouts.md",
  "docs/roadmaps/post-v1.1-polish.md",
  "docs/roadmaps/post-v1.1-execution-plan.md",
  "docs/roadmaps/post-v1.1-implementation-map.md",
  "docs/roadmaps/post-v1.1-additional-scope-plan.md",
  STATUS_NOTE_PATH,
  "docs/sprints/sprint-68-temp-artifact-hygiene.md",
  "docs/sprints/sprint-69-repo-artifact-hygiene.md",
  "docs/sprints/sprint-70-iframe-warning-cleanup.md",
  "docs/sprints/sprint-71-duplicate-copy-hygiene.md",
  "docs/sprints/sprint-72-public-release-foundations.md",
  "scripts/maintainers/durability-stewardship.js",
  "scripts/maintainers/duplicate-copy-hygiene.js",
  "scripts/maintainers/issue-reproduction-kit.js",
  "scripts/maintainers/recovery-incident-fixtures.js",
  "scripts/maintainers/fixture-provenance-ledger.js",
  "scripts/maintainers/repo-artifact-hygiene.js",
  "scripts/maintainers/review-dossier-pack.js",
  "scripts/maintainers/temp-artifact-hygiene.js",
  "scripts/maintainers/validation-receipts.js",
  "scripts/fixture-provenance-families.js",
  "scripts/release/release-witness-pack.js",
  "scripts/validation-profiles.js",
  "src-tauri/src/recovery_drill.rs"
]);

const REQUIRED_PATHS = Object.freeze([
  PACKAGE_JSON_PATH,
  ...REQUIRED_TEXT_FILES,
  "scripts/verify-local.sh",
  "scripts/merge-sprint-pr.sh"
]);

const ROTATION_OPS_KIT_PACKAGE_SCRIPTS = Object.freeze({
  "contributor:starter:check": "node scripts/contributors/starter-kit.js",
  "contributor:validation:sandbox": "node scripts/contributors/validation-sandbox.js",
  "maintainer:durability:check": "node scripts/maintainers/durability-stewardship.js",
  "maintainer:temp-hygiene": "node scripts/maintainers/temp-artifact-hygiene.js",
  "maintainer:artifact-hygiene": "node scripts/maintainers/repo-artifact-hygiene.js",
  "maintainer:duplicate-copy-hygiene": "node scripts/maintainers/duplicate-copy-hygiene.js",
  "maintainer:rotation:drill": "node scripts/maintainers/rotation-drill.js",
  "maintainer:validation:receipt": "node scripts/maintainers/validation-receipts.js",
  "maintainer:provenance:ledger": "node scripts/maintainers/fixture-provenance-ledger.js",
  "maintainer:review:dossier": "node scripts/maintainers/review-dossier-pack.js",
  "maintainer:issue-kit": "node scripts/maintainers/issue-reproduction-kit.js",
  "maintainer:recovery:drill":
    "cargo run --manifest-path src-tauri/Cargo.toml --bin recovery-drill -- run --force",
  "maintainer:recovery:fixtures": "node scripts/maintainers/recovery-incident-fixtures.js",
  "fixtures:transfer:smoke":
    "cargo run --manifest-path src-tauri/Cargo.toml --bin transfer-fixtures -- smoke",
  "performance:gates:run":
    "cargo run --manifest-path src-tauri/Cargo.toml --bin performance-gates -- run --refresh --force",
  "compatibility:matrix:run":
    "cargo run --manifest-path src-tauri/Cargo.toml --bin compatibility-matrix -- run --force",
  "release:boundary": "node scripts/release/release-boundary-regressions.js",
  "release:ledger": "node scripts/release/release-evidence-ledger.js",
  "release:publish:assets": "node scripts/release/release-publish-assets.js",
  "release:verify:publish": "node scripts/release/verify-publish-assets.js",
  "release:witness": "node scripts/release/release-witness-pack.js"
});

const ISSUE_KIT_DEFAULT_CATEGORIES = Object.freeze([
  "transfer-fixtures",
  "compatibility"
]);

const ROTATION_OPS_KIT_DOC_TOKENS = Object.freeze({
  "docs/maintainers/ops-kit.md": Object.freeze([
    "./scripts/verify-local.sh",
    "npm run maintainer:evidence:freshness",
    "evidence-freshness.md",
    "npm run contributor:starter:check",
    "npm run contributor:validation:sandbox",
    "./scripts/merge-sprint-pr.sh",
    "npm run fixtures:transfer:smoke",
    "npm run performance:gates:run",
    "npm run compatibility:matrix:run",
    "npm run release:ledger",
    "npm run release:verify:publish",
    "npm run release:publish:assets",
    "npm run release:witness -- --ledger-path <path> --output-dir <dir>",
    "npm run maintainer:recovery:drill",
    "npm run maintainer:durability:check",
    "npm run maintainer:temp-hygiene",
    "npm run maintainer:artifact-hygiene",
    "npm run maintainer:validation:receipt -- --profile <id> --output-path <path>",
    "npm run maintainer:provenance:ledger",
    "npm run maintainer:review:dossier -- --validation-receipt <path> --issue-kit-dir <dir> --output-dir <dir>",
    "npm run maintainer:recovery:fixtures",
    "npm run maintainer:issue-kit -- --support-bundle <path> --output-dir <dir>",
    "LICENSE",
    "NOTICE",
    "GOVERNANCE.md",
    "SUPPORT.md",
    "SECURITY.md",
    "CODE_OF_CONDUCT.md",
    "workflow script-path",
    "artifacts/transfer-fixtures/catalog.json",
    "artifacts/performance-gates/report.json",
    "artifacts/compatibility-matrix/report.json",
    "release-publish/release-evidence-ledger.json",
    "release-publish/release-index.json",
    "release-publish/latest.json",
    "release-witness/release-witness.json",
    "artifacts/recovery-drill/report.json",
    "../process/validation-receipts.md",
    "artifacts/fixture-provenance-ledger/report.json",
    "../process/review-dossier-pack.md",
    "review-dossier.json",
    "review-dossier.md",
    "artifacts/recovery-incident-fixtures/report.json",
    "issue-summary.md",
    "issue-reproduction-kit.json",
    "evidence/support-bundle/"
  ]),
  "docs/maintainers/rotation-drill.md": Object.freeze([
    "npm run maintainer:rotation:drill",
    "npm run maintainer:evidence:freshness",
    "npm run contributor:starter:check",
    "npm run contributor:validation:sandbox",
    "./scripts/verify-local.sh",
    "./scripts/merge-sprint-pr.sh",
    "npm run fixtures:transfer:smoke",
    "npm run compatibility:matrix:run",
    "npm run release:boundary",
    "npm run release:verify:publish",
    "npm run release:witness -- --ledger-path <path> --output-dir <dir>",
    "npm run release:publish:assets",
    "npm run maintainer:issue-kit -- --support-bundle /absolute/path/to/exported.support-bundle.json --output-dir /tmp/900project-issue-kit",
    "npm run maintainer:recovery:drill",
    "npm run maintainer:durability:check",
    "npm run maintainer:temp-hygiene",
    "npm run maintainer:artifact-hygiene",
    "npm run maintainer:validation:receipt",
    "npm run maintainer:provenance:ledger",
    "npm run maintainer:review:dossier",
    "npm run maintainer:recovery:fixtures",
    "artifacts/transfer-fixtures/catalog.json",
    "artifacts/compatibility-matrix/report.json",
    "release-publish/release-evidence-ledger.json",
    "release-witness/release-witness.json",
    "release-publish/latest.json",
    "artifacts/recovery-drill/report.json",
    "../process/validation-receipts.md",
    "artifacts/fixture-provenance-ledger/report.json",
    "../process/review-dossier-pack.md",
    "review-dossier.json",
    "review-dossier.md",
    "artifacts/recovery-incident-fixtures/report.json"
  ])
});

const MAINTAINER_EVIDENCE_PACKAGE_SCRIPTS = Object.freeze({
  "maintainer:evidence:freshness": "node scripts/maintainers/evidence-freshness.js"
});

const MAINTAINER_EVIDENCE_DOC_TOKENS = Object.freeze({
  "docs/maintainers/evidence-freshness.md": Object.freeze([
    "npm run maintainer:evidence:freshness",
    "node --test scripts/maintainers/evidence-freshness.test.js",
    "./scripts/verify-local.sh",
    "docs/contributors/validation-sandbox.md",
    "docs/process/durability-stewardship.md",
    "docs/process/repo-artifact-hygiene.md",
    "docs/process/duplicate-copy-hygiene.md",
    "docs/process/temp-artifact-hygiene.md",
    "docs/process/validation-receipts.md",
    "docs/process/fixture-provenance-ledger.md",
    "docs/process/review-dossier-pack.md",
    "docs/process/release-boundary-regressions.md",
    "docs/maintainers/ops-kit.md",
    "docs/maintainers/handoff-pack.md",
    "docs/maintainers/issue-reproduction-kits.md",
    "docs/process/release-witness-pack.md",
    "docs/process/recovery-durability-drill.md",
    "docs/process/recovery-incident-fixtures.md"
  ]),
  "docs/maintainers/handoff-pack.md": Object.freeze([
    "Does the maintainer evidence map still match the repo-owned artifact paths?",
    "npm run maintainer:evidence:freshness",
    "evidence-freshness.md",
    CLOSEOUT_SPRINT_LABEL,
    `Ordered continuation after ${CLOSEOUT_SPRINT_LABEL}`,
    NO_ACTIVE_CONTINUATION_LABEL,
    "../sprints/sprint-67-final-closeout.md",
    "../sprints/sprint-72-public-release-foundations.md",
    "../sprints/sprint-71-duplicate-copy-hygiene.md",
    "../sprints/sprint-70-iframe-warning-cleanup.md",
    "../../LICENSE",
    "../../NOTICE",
    "../../GOVERNANCE.md",
    "../../SUPPORT.md",
    "../../SECURITY.md",
    "../../CODE_OF_CONDUCT.md",
    "npm run maintainer:durability:check",
    "npm run maintainer:temp-hygiene",
    "npm run maintainer:artifact-hygiene",
    "npm run maintainer:duplicate-copy-hygiene",
    "npm run maintainer:validation:receipt -- --profile <id> --output-path <path>",
    "npm run maintainer:provenance:ledger",
    "npm run maintainer:review:dossier",
    "npm run contributor:validation:sandbox"
  ]),
  "docs/process/local-validation.md": Object.freeze([
    "npm run maintainer:evidence:freshness",
    "node --test scripts/maintainers/evidence-freshness.test.js",
    "baseline repo verifier: `./scripts/verify-local.sh`",
    "run `npm run contributor:validation:sandbox` for Sprint 55",
    "run `npm run maintainer:durability:check` for Sprint 56",
    "run `npm run maintainer:validation:receipt -- --profile closeout --output-path artifacts/validation-receipts/closeout.json` for Sprint 57",
    "run `npm run maintainer:provenance:ledger` for Sprint 58",
    "run `npm run maintainer:review:dossier -- --validation-receipt <path> --issue-kit-dir <dir> --output-dir <dir>` for Sprint 59",
    "run `./node_modules/.bin/vitest run src/lib/maintainer-panel.test.ts src/lib/file-dialog.test.ts` for Sprint 61",
    "run `CARGO_TARGET_DIR=/tmp/900project-sprint63-cargo cargo test --manifest-path src-tauri/Cargo.toml --lib --bins --tests` plus `./node_modules/.bin/vitest run src/lib/schedule.test.ts src/lib/calendar.test.ts` for Sprint 63",
    "run `cargo fmt --manifest-path src-tauri/Cargo.toml` plus `CARGO_TARGET_DIR=/tmp/900project-sprint66-cargo cargo test --lib --bins --tests --manifest-path src-tauri/Cargo.toml` plus `npm run check` for Sprint 66",
    "run `git ls-files --error-unmatch docs/sprints/sprint-67-final-closeout.md` plus `node --test scripts/maintainers/evidence-freshness.test.js` plus `npm run maintainer:evidence:freshness` plus `git diff --check` for Sprint 67",
    "run `node --test scripts/maintainers/temp-artifact-hygiene.test.js` plus `npm run maintainer:temp-hygiene` plus `git diff --check` for Sprint 68",
    "run `node --test scripts/maintainers/repo-artifact-hygiene.test.js` plus `npm run maintainer:artifact-hygiene` plus `git diff --check` for Sprint 69",
    "run `./node_modules/.bin/svelte-check --tsconfig ./tsconfig.json` plus `./node_modules/.bin/vite build` plus `./node_modules/.bin/vitest run src/App.test.ts src/lib/attachments.test.ts` plus `git diff --check` for Sprint 70",
    "run `node --test scripts/maintainers/duplicate-copy-hygiene.test.js` plus `npm run maintainer:duplicate-copy-hygiene` plus `git diff --check` for Sprint 71",
    "run `node --test scripts/release/release-boundary-regressions.test.js` plus `npm run release:boundary` plus `git diff --check` for Sprint 72",
    "VERIFY_KEEP_CARGO_TARGET_DIR=1 ./scripts/verify-local.sh",
    "add `--caveat ci-billing-blocked`",
    "focused command contract: `npm run maintainer:durability:check`",
    "focused command contract: `npm run maintainer:temp-hygiene`",
    "focused command contract: `npm run maintainer:artifact-hygiene`",
    "focused command contract: `npm run maintainer:duplicate-copy-hygiene`",
    "focused command contract: `npm run maintainer:validation:receipt -- --profile <id> --output-path <path>`",
    "focused command contract: `npm run maintainer:provenance:ledger`",
    "focused command contract: `npm run maintainer:review:dossier -- --validation-receipt <path> --issue-kit-dir <dir> --output-dir <dir>`"
  ])
});

const ISSUE_KIT_DOC_TOKENS = Object.freeze([
  "npm run maintainer:issue-kit --",
  "--support-bundle /absolute/path/to/exported.support-bundle.json",
  "--output-dir /tmp/900project-issue-kit",
  "--include release-evidence,performance",
  "issue-summary.md",
  "issue-reproduction-kit.json",
  "evidence/support-bundle/support-bundle.json",
  "release-publish/release-evidence-ledger.json",
  "artifacts/transfer-fixtures/catalog.json",
  "artifacts/performance-gates/report.json",
  "artifacts/compatibility-matrix/report.json",
  "transfer-fixtures",
  "compatibility",
  "performance",
  "release-evidence",
  "all"
]);

const ISSUE_KIT_SOURCE_TOKENS = Object.freeze([
  'export const ISSUE_KIT_FILE_NAME = "issue-reproduction-kit.json";',
  'export const ISSUE_SUMMARY_FILE_NAME = "issue-summary.md";',
  'workspaceRelativePath: "release-publish/release-evidence-ledger.json"',
  'workspaceRelativePath: "artifacts/transfer-fixtures/catalog.json"',
  'workspaceRelativePath: "artifacts/performance-gates/report.json"',
  'workspaceRelativePath: "artifacts/compatibility-matrix/report.json"'
]);

const RELEASE_WITNESS_DOC_TOKENS = Object.freeze([
  "npm run release:witness --",
  "--ledger-path release-publish/release-evidence-ledger.json",
  "--output-dir release-witness",
  "--github-release-snapshot /absolute/path/to/github-release-snapshot.json",
  "release-witness/release-witness.json",
  "release-witness/evidence/release-boundary/release-boundary-regressions.json",
  "release-witness/evidence/github-release/github-release-snapshot.json"
]);

const RELEASE_WITNESS_SOURCE_TOKENS = Object.freeze([
  'export const RELEASE_WITNESS_FILE_NAME = "release-witness.json";',
  'ledgerPath = "release-publish/release-evidence-ledger.json"',
  'env.RELEASE_WITNESS_LEDGER_PATH || "release-publish/release-evidence-ledger.json"'
]);

const RECOVERY_DRILL_DOC_TOKENS = Object.freeze([
  "npm run maintainer:recovery:drill",
  "npm run maintainer:recovery:drill -- --root artifacts/recovery-drill-custom",
  "artifacts/recovery-drill/",
  "artifacts/recovery-drill/report.json",
  "artifacts/recovery-drill/compatibility-matrix/report.json"
]);

const RECOVERY_DRILL_SOURCE_TOKENS = Object.freeze([
  'const DEFAULT_RECOVERY_DRILL_ROOT: &str = "artifacts/recovery-drill";',
  'let compatibility_root = root.join("compatibility-matrix");',
  'write_json(&root.join("report.json"), &report)?;'
]);

const RECOVERY_INCIDENT_FIXTURE_DOC_TOKENS = Object.freeze([
  "npm run maintainer:recovery:fixtures",
  "npm run maintainer:recovery:fixtures -- --root artifacts/recovery-drill-custom --output-root artifacts/recovery-incident-fixtures-custom",
  "npm run maintainer:recovery:fixtures -- --report-path artifacts/recovery-drill/report.json",
  "artifacts/recovery-drill/",
  "artifacts/recovery-incident-fixtures/",
  "artifacts/recovery-incident-fixtures/report.json",
  "artifacts/recovery-incident-fixtures/incidents/<scenario-id>.json"
]);

const RECOVERY_INCIDENT_FIXTURE_SOURCE_TOKENS = Object.freeze([
  'export const DEFAULT_RECOVERY_DRILL_ROOT = "artifacts/recovery-drill";',
  'export const DEFAULT_RECOVERY_INCIDENT_FIXTURE_OUTPUT_ROOT =',
  '"artifacts/recovery-incident-fixtures";',
  'export const RECOVERY_INCIDENT_FIXTURE_PACK_FILE_NAME = "report.json";',
  'export const RECOVERY_INCIDENT_FIXTURE_INCIDENTS_DIRECTORY = "incidents";'
]);

const DURABILITY_STEWARDSHIP_DOC_TOKENS = Object.freeze([
  "npm run maintainer:durability:check",
  "node --test scripts/maintainers/durability-stewardship.test.js",
  "portable-state durability",
  "local machine troubleshooting",
  "npm run maintainer:recovery:drill",
  "artifacts/recovery-drill/report.json",
  "artifacts/recovery-drill/compatibility-matrix/report.json",
  "npm run compatibility:matrix:run",
  "artifacts/compatibility-matrix/report.json",
  "artifacts/recovery-incident-fixtures/report.json",
  "Do not retain live workspace databases, attachment blobs, or `.900proj` bundles inside public-safe troubleshooting artifacts."
]);

const DURABILITY_STEWARDSHIP_SOURCE_TOKENS = Object.freeze([
  'export const DURABILITY_GUIDE_PATH = "docs/process/durability-stewardship.md";',
  '"maintainer:durability:check",',
  '"portable-state-boundary",',
  '"recovery-verification-cadence",',
  '"issue-safe-artifact-retention"'
]);

const TEMP_ARTIFACT_HYGIENE_DOC_TOKENS = Object.freeze([
  "npm run maintainer:temp-hygiene",
  "npm run maintainer:temp-hygiene -- --delete",
  "--include-recent --min-age-minutes 0",
  "VERIFY_KEEP_CARGO_TARGET_DIR=1 ./scripts/verify-local.sh",
  "900project-*",
  "it does not remove an explicitly supplied `CARGO_TARGET_DIR`",
  "node --test scripts/maintainers/temp-artifact-hygiene.test.js"
]);

const TEMP_ARTIFACT_HYGIENE_SOURCE_TOKENS = Object.freeze([
  `export const TEMP_ARTIFACT_HYGIENE_GUIDE_PATH = "${TEMP_ARTIFACT_HYGIENE_GUIDE_PATH}";`,
  'export const TEMP_ARTIFACT_PREFIX = "900project-";',
  `export const DEFAULT_MIN_AGE_MINUTES = ${DEFAULT_MIN_AGE_MINUTES};`,
  `export const VERIFY_KEEP_CARGO_TARGET_DIR_ENV_VAR = "${VERIFY_KEEP_CARGO_TARGET_DIR_ENV_VAR}";`,
  'const TEST_ROOT_OVERRIDE_ENV_VAR = "MAINTAINER_TEMP_HYGIENE_ROOTS";'
]);

const REPO_ARTIFACT_HYGIENE_DOC_TOKENS = Object.freeze([
  "npm run maintainer:artifact-hygiene",
  "npm run maintainer:artifact-hygiene -- --delete",
  "release-downloads/",
  "release-publish/",
  "release-witness/",
  ".tmp-release-witness-*",
  "It does not:",
  "node --test scripts/maintainers/repo-artifact-hygiene.test.js"
]);

const REPO_ARTIFACT_HYGIENE_SOURCE_TOKENS = Object.freeze([
  `export const REPO_ARTIFACT_HYGIENE_GUIDE_PATH = "${REPO_ARTIFACT_HYGIENE_GUIDE_PATH}";`,
  `export const REPO_ARTIFACT_ROOT = "${REPO_ARTIFACT_ROOT}";`,
  `"${REPO_RELEASE_OUTPUT_ROOTS[0]}"`,
  `"${REPO_RELEASE_OUTPUT_ROOTS[1]}"`,
  `"${REPO_RELEASE_OUTPUT_ROOTS[2]}"`,
  `"${REPO_ROOT_TEMP_PREFIXES[0]}"`,
  '"tracked-content"'
]);

const REPO_ARTIFACT_HYGIENE_GITIGNORE_TOKENS = Object.freeze([
  "artifacts/",
  "release-downloads/",
  "release-publish/",
  "release-witness/",
  ".tmp-release-witness-*/"
]);

const DUPLICATE_COPY_HYGIENE_DOC_TOKENS = Object.freeze([
  "npm run maintainer:duplicate-copy-hygiene",
  "npm run maintainer:duplicate-copy-hygiene -- --delete",
  "npm run maintainer:duplicate-copy-hygiene -- --delete --include-divergent",
  "* 2.*",
  "* 3.*",
  "tracked canonical file",
  "node --test scripts/maintainers/duplicate-copy-hygiene.test.js"
]);

const DUPLICATE_COPY_HYGIENE_SOURCE_TOKENS = Object.freeze([
  `export const DUPLICATE_COPY_HYGIENE_GUIDE_PATH = "${DUPLICATE_COPY_HYGIENE_GUIDE_PATH}";`,
  `"${DUPLICATE_COPY_SUFFIXES[0]}"`,
  `"${DUPLICATE_COPY_SUFFIXES[1]}"`,
  '"duplicates-found"',
  '"review-required"'
]);

const VALIDATION_RECEIPT_DOC_TOKENS = Object.freeze([
  "npm run maintainer:validation:receipt --",
  "--profile maintainer-durability",
  "--profile maintainer-temp-hygiene",
  "--profile maintainer-repo-artifacts",
  "--caveat codex-local-node-stall",
  "--output-path artifacts/validation-receipts/maintainer-durability.json",
  "--output-path artifacts/validation-receipts/maintainer-temp-hygiene.json",
  "--output-path artifacts/validation-receipts/maintainer-repo-artifacts.json",
  "--profile closeout",
  "--caveat ci-billing-blocked",
  "--output-path artifacts/validation-receipts/closeout.json",
  "--list-profiles",
  "node --test scripts/maintainers/validation-receipts.test.js",
  "The receipt does not prove success by itself.",
  "../contributors/validation-sandbox.md",
  "local-validation.md"
]);

const VALIDATION_RECEIPT_SOURCE_TOKENS = Object.freeze([
  'export const VALIDATION_RECEIPT_FORMAT_VERSION = 1;',
  'export const VALIDATION_RECEIPT_GUIDE_PATH = "docs/process/validation-receipts.md";',
  '"maintainer:validation:receipt"',
  'receipt_type: "validation-receipt"',
  '"scripts/validation-profiles.js"'
]);

const FIXTURE_PROVENANCE_LEDGER_DOC_TOKENS = Object.freeze([
  "npm run maintainer:provenance:ledger",
  "artifacts/fixture-provenance-ledger/report.json",
  "--list-families",
  "scripts/fixture-provenance-families.js",
  "`synthetic`",
  "`derived-local`",
  "`copied-and-derived`"
]);

const FIXTURE_PROVENANCE_LEDGER_SOURCE_TOKENS = Object.freeze([
  "export const FIXTURE_PROVENANCE_LEDGER_FORMAT_VERSION = 1;",
  'export const FIXTURE_PROVENANCE_LEDGER_GUIDE_PATH =',
  '"docs/process/fixture-provenance-ledger.md";',
  'export const DEFAULT_FIXTURE_PROVENANCE_LEDGER_OUTPUT_PATH =',
  '"artifacts/fixture-provenance-ledger/report.json";',
  'families: FIXTURE_PROVENANCE_FAMILIES.map((family) =>'
]);

const FIXTURE_PROVENANCE_FAMILY_SOURCE_TOKENS = Object.freeze([
  'id: "transfer-fixtures"',
  'id: "performance-gates"',
  'id: "compatibility-matrix"',
  'id: "recovery-drill"',
  'id: "recovery-incident-fixtures"',
  'id: "release-evidence-ledger"',
  'id: "release-witness-pack"',
  'id: "validation-receipts"',
  'provenanceClassification: "synthetic"',
  'provenanceClassification: "derived-local"',
  'provenanceClassification: "copied-and-derived"'
]);

const REVIEW_DOSSIER_DOC_TOKENS = Object.freeze([
  "npm run maintainer:review:dossier --",
  "--validation-receipt artifacts/validation-receipts/closeout.json",
  "--provenance-ledger artifacts/fixture-provenance-ledger/report.json",
  "--issue-kit-dir /tmp/900project-issue-kit",
  "--fixture-family transfer-fixtures",
  REVIEW_DOSSIER_FILE_NAME,
  REVIEW_DOSSIER_SUMMARY_FILE_NAME,
  "source_workspace_relative_path",
  "Copy only repo-owned public-safe evidence or generated dossier metadata"
]);

const REVIEW_DOSSIER_SOURCE_TOKENS = Object.freeze([
  `export const REVIEW_DOSSIER_PACK_FORMAT_VERSION = ${REVIEW_DOSSIER_PACK_FORMAT_VERSION};`,
  `export const REVIEW_DOSSIER_GUIDE_PATH = "${REVIEW_DOSSIER_GUIDE_PATH}";`,
  `export const REVIEW_DOSSIER_FILE_NAME = "${REVIEW_DOSSIER_FILE_NAME}";`,
  `export const REVIEW_DOSSIER_SUMMARY_FILE_NAME = "${REVIEW_DOSSIER_SUMMARY_FILE_NAME}";`,
  "linked_source_path_count:",
  'source_workspace_relative_path:',
  'readOption("validation-receipt"',
  'readOption("issue-kit-dir"'
]);

const CONTINUATION_STATUS_DOC_TOKENS = Object.freeze({
  "README.md": Object.freeze([
    "Offline-first project management for teams that need capable software without subscriptions, servers, or reliable internet.",
    "900Project is part of the [900 Labs impact mission](https://www.900labs.com/impact)",
    "[900Project v0.1.2](https://github.com/900Labs/900Project/releases/tag/v0.1.2)",
    "./scripts/verify-local.sh",
    "docs/contributors/starter-kit.md",
    "docs/maintainers/handoff-pack.md",
    "docs/process/local-validation.md",
    "docs/roadmaps/post-v1.1-polish.md",
    "Detailed architecture decisions, process guides, historical sprint notes, and maintainer evidence live under [`docs/`](docs/)."
  ]),
  "docs/roadmaps/post-v1.1-polish.md": Object.freeze([
    FINAL_CLOSEOUT_STATUS_LINE,
    "## Sprint 67 Final Closeout And Completed Additional-Scope Lane",
    `${CLOSEOUT_SPRINT_LABEL} closes the repo-owned status surface after ${FINAL_PRODUCT_SPRINT_LABEL} delivered the final product slice.`
  ]),
  "docs/roadmaps/post-v1.1-execution-plan.md": Object.freeze([
    EXECUTION_PLAN_CLOSEOUT_STATE_LINE,
    REMAINING_ORDERED_CONTINUATION_LABEL,
    `${CLOSEOUT_SPRINT_LABEL} is complete as the final closeout-status and drift-guard slice.`,
    "This ordered lane is complete and no active continuation slice remains."
  ]),
  "docs/maintainers/handoff-pack.md": Object.freeze([
    NO_ACTIVE_CONTINUATION_LABEL,
    "../sprints/sprint-67-final-closeout.md",
    `Ordered continuation after ${CLOSEOUT_SPRINT_LABEL}`
  ]),
  "docs/maintainers/ops-kit.md": Object.freeze([
    `${CLOSEOUT_SPRINT_LABEL} closed the repo-owned status surface after ${FINAL_PRODUCT_SPRINT_LABEL} completed the final product slice.`,
    NO_ACTIVE_CONTINUATION_LABEL,
    REMAINING_ORDERED_CONTINUATION_LABEL
  ]),
  "docs/roadmaps/post-v1.1-implementation-map.md": Object.freeze([
    `${CLOSEOUT_SPRINT_LABEL} is complete.`,
    NO_ACTIVE_CONTINUATION_LABEL,
    REMAINING_ORDERED_CONTINUATION_LABEL,
    `${FINAL_PRODUCT_SPRINT_LABEL} is complete as the print-ready PDF slice. ${CLOSEOUT_SPRINT_LABEL} is complete as the closeout-status and drift-guard slice.`
  ]),
  "docs/roadmaps/post-v1.1-additional-scope-plan.md": Object.freeze([
    `${CLOSEOUT_SPRINT_LABEL} is complete.`,
    NO_ACTIVE_CONTINUATION_LABEL,
    REMAINING_ORDERED_CONTINUATION_LABEL,
    "## Post-Sprint-59 Additional Scope Lane"
  ]),
  [STATUS_NOTE_PATH]: Object.freeze([
    "README.md",
    "docs/roadmaps/post-v1.1-polish.md",
    "docs/roadmaps/post-v1.1-execution-plan.md",
    "docs/roadmaps/post-v1.1-implementation-map.md",
    "docs/roadmaps/post-v1.1-additional-scope-plan.md",
    "docs/maintainers/handoff-pack.md",
    "docs/maintainers/ops-kit.md",
    "docs/process/local-validation.md",
    "scripts/maintainers/evidence-freshness.js",
    "scripts/maintainers/evidence-freshness.test.js",
    "node --test scripts/maintainers/evidence-freshness.test.js",
    "npm run maintainer:evidence:freshness",
    `Remaining ordered continuation after ${CLOSEOUT_SPRINT_LABEL}: ${REMAINING_ORDERED_CONTINUATION}`
  ])
});

function fail(message) {
  throw new Error(message);
}

function ensure(condition, message) {
  if (!condition) {
    fail(message);
  }
}

function repoPath(repoRoot, relativePath) {
  return path.join(repoRoot, relativePath);
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function readText(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

function assertTextIncludes(text, token, label) {
  if (!text.includes(token)) {
    fail(`${label} is missing required contract token: ${token}`);
  }
}

function ensureTrackedPath(inputs, relativePath) {
  ensure(
    inputs.pathTrackedByPath[relativePath] === true,
    `Missing required tracked repo path: ${relativePath}`
  );
  ensure(
    inputs.pathExistsByPath[relativePath] === true,
    `Tracked repo path is missing from the working tree: ${relativePath}`
  );
}

function readTrackedText(inputs, relativePath) {
  ensureTrackedPath(inputs, relativePath);

  const text = inputs.fileTextByPath[relativePath];
  ensure(typeof text === "string", `Expected to load tracked text for ${relativePath}`);
  return text;
}

function verifyPackageScript(inputs, scriptName, expectedCommand) {
  ensureTrackedPath(inputs, PACKAGE_JSON_PATH);

  const actualCommand = inputs.packageManifest?.scripts?.[scriptName];
  ensure(
    typeof actualCommand === "string",
    `package.json is missing required script ${scriptName}`
  );
  ensure(
    actualCommand === expectedCommand,
    `package.json script ${scriptName} drifted from the maintained contract. Expected "${expectedCommand}" but found "${actualCommand}".`
  );

  return {
    name: scriptName,
    command: actualCommand
  };
}

function verifyPathExists(inputs, relativePath) {
  ensureTrackedPath(inputs, relativePath);
  return relativePath;
}

function verifyTextContract(inputs, relativePath, requiredTokens) {
  const text = readTrackedText(inputs, relativePath);

  for (const token of requiredTokens) {
    assertTextIncludes(text, token, relativePath);
  }

  return {
    path: relativePath,
    tokenCount: requiredTokens.length
  };
}

function verifyExactValue(label, actualValue, expectedValue) {
  ensure(
    actualValue === expectedValue,
    `${label} drifted from the maintained contract. Expected "${expectedValue}" but found "${actualValue}".`
  );

  return {
    label,
    value: actualValue
  };
}

function verifyExactArray(label, actualValue, expectedValue) {
  ensure(
    JSON.stringify(actualValue) === JSON.stringify(expectedValue),
    `${label} drifted from the maintained contract. Expected ${JSON.stringify(expectedValue)} but found ${JSON.stringify(actualValue)}.`
  );

  return {
    label,
    value: [...actualValue]
  };
}

export function loadEvidenceFreshnessInputs({ repoRoot = process.cwd() } = {}) {
  const pathExistsByPath = Object.create(null);
  const pathTrackedByPath = Object.create(null);
  const fileTextByPath = Object.create(null);
  const trackedPaths = new Set(
    execFileSync("git", ["ls-files", "-z", "--", ...REQUIRED_PATHS], {
      cwd: repoRoot,
      encoding: "utf8"
    })
      .split("\0")
      .filter(Boolean)
  );

  for (const relativePath of REQUIRED_PATHS) {
    pathExistsByPath[relativePath] = fs.existsSync(repoPath(repoRoot, relativePath));
    pathTrackedByPath[relativePath] = trackedPaths.has(relativePath);
  }

  for (const relativePath of REQUIRED_TEXT_FILES) {
    if (pathExistsByPath[relativePath]) {
      fileTextByPath[relativePath] = readText(repoPath(repoRoot, relativePath));
    }
  }

  return {
    repoRoot,
    packageManifest: pathExistsByPath[PACKAGE_JSON_PATH]
      ? readJson(repoPath(repoRoot, PACKAGE_JSON_PATH))
      : null,
    pathExistsByPath,
    pathTrackedByPath,
    fileTextByPath
  };
}

export function verifyRotationOpsKitSurface(inputs) {
  const docs = Object.entries(ROTATION_OPS_KIT_DOC_TOKENS).map(([relativePath, tokens]) =>
    verifyTextContract(inputs, relativePath, tokens)
  );
  const packageScripts = Object.entries(ROTATION_OPS_KIT_PACKAGE_SCRIPTS).map(
    ([scriptName, command]) => verifyPackageScript(inputs, scriptName, command)
  );
  const shellPaths = [
    verifyPathExists(inputs, "scripts/verify-local.sh"),
    verifyPathExists(inputs, "scripts/merge-sprint-pr.sh")
  ];

  return {
    docs,
    packageScripts,
    shellPaths
  };
}

export function verifyIssueKitArtifactMap(inputs) {
  const doc = verifyTextContract(
    inputs,
    "docs/maintainers/issue-reproduction-kits.md",
    ISSUE_KIT_DOC_TOKENS
  );
  const source = verifyTextContract(
    inputs,
    "scripts/maintainers/issue-reproduction-kit.js",
    ISSUE_KIT_SOURCE_TOKENS
  );
  const packageScript = verifyPackageScript(
    inputs,
    "maintainer:issue-kit",
    "node scripts/maintainers/issue-reproduction-kit.js"
  );
  const constants = [
    verifyExactArray(
      "DEFAULT_EVIDENCE_CATEGORIES",
      DEFAULT_EVIDENCE_CATEGORIES,
      ISSUE_KIT_DEFAULT_CATEGORIES
    ),
    verifyExactValue(
      "ISSUE_KIT_FILE_NAME",
      ISSUE_KIT_FILE_NAME,
      "issue-reproduction-kit.json"
    ),
    verifyExactValue(
      "ISSUE_SUMMARY_FILE_NAME",
      ISSUE_SUMMARY_FILE_NAME,
      "issue-summary.md"
    ),
    verifyExactValue(
      "SUPPORT_BUNDLE_COPY_NAME",
      SUPPORT_BUNDLE_COPY_NAME,
      "support-bundle.json"
    )
  ];

  return {
    doc,
    source,
    packageScript,
    constants
  };
}

export function verifyMaintainerEvidenceGuideSurface(inputs) {
  const docs = Object.entries(MAINTAINER_EVIDENCE_DOC_TOKENS).map(([relativePath, tokens]) =>
    verifyTextContract(inputs, relativePath, tokens)
  );
  const packageScripts = Object.entries(MAINTAINER_EVIDENCE_PACKAGE_SCRIPTS).map(
    ([scriptName, command]) => verifyPackageScript(inputs, scriptName, command)
  );

  return {
    docs,
    packageScripts
  };
}

export function verifyReleaseWitnessArtifactMap(inputs) {
  const doc = verifyTextContract(
    inputs,
    "docs/process/release-witness-pack.md",
    RELEASE_WITNESS_DOC_TOKENS
  );
  const source = verifyTextContract(
    inputs,
    "scripts/release/release-witness-pack.js",
    RELEASE_WITNESS_SOURCE_TOKENS
  );
  const packageScript = verifyPackageScript(
    inputs,
    "release:witness",
    "node scripts/release/release-witness-pack.js"
  );
  const constants = [
    verifyExactValue(
      "RELEASE_WITNESS_FILE_NAME",
      RELEASE_WITNESS_FILE_NAME,
      "release-witness.json"
    ),
    verifyExactValue(
      "BOUNDARY_REPORT_OUTPUT_RELATIVE_PATH",
      BOUNDARY_REPORT_OUTPUT_RELATIVE_PATH,
      path.join("evidence", "release-boundary", "release-boundary-regressions.json")
    ),
    verifyExactValue(
      "GITHUB_RELEASE_SNAPSHOT_OUTPUT_RELATIVE_PATH",
      GITHUB_RELEASE_SNAPSHOT_OUTPUT_RELATIVE_PATH,
      path.join("evidence", "github-release", "github-release-snapshot.json")
    )
  ];

  return {
    doc,
    source,
    packageScript,
    constants
  };
}

export function verifyRecoveryDrillArtifactMap(inputs) {
  const doc = verifyTextContract(
    inputs,
    "docs/process/recovery-durability-drill.md",
    RECOVERY_DRILL_DOC_TOKENS
  );
  const source = verifyTextContract(
    inputs,
    "src-tauri/src/recovery_drill.rs",
    RECOVERY_DRILL_SOURCE_TOKENS
  );
  const packageScript = verifyPackageScript(
    inputs,
    "maintainer:recovery:drill",
    "cargo run --manifest-path src-tauri/Cargo.toml --bin recovery-drill -- run --force"
  );

  return {
    doc,
    source,
    packageScript
  };
}

export function verifyRecoveryIncidentFixtureArtifactMap(inputs) {
  const doc = verifyTextContract(
    inputs,
    "docs/process/recovery-incident-fixtures.md",
    RECOVERY_INCIDENT_FIXTURE_DOC_TOKENS
  );
  const source = verifyTextContract(
    inputs,
    "scripts/maintainers/recovery-incident-fixtures.js",
    RECOVERY_INCIDENT_FIXTURE_SOURCE_TOKENS
  );
  const packageScript = verifyPackageScript(
    inputs,
    "maintainer:recovery:fixtures",
    "node scripts/maintainers/recovery-incident-fixtures.js"
  );
  const constants = [
    verifyExactValue(
      "DEFAULT_RECOVERY_DRILL_ROOT",
      DEFAULT_RECOVERY_DRILL_ROOT,
      "artifacts/recovery-drill"
    ),
    verifyExactValue(
      "DEFAULT_RECOVERY_INCIDENT_FIXTURE_OUTPUT_ROOT",
      DEFAULT_RECOVERY_INCIDENT_FIXTURE_OUTPUT_ROOT,
      "artifacts/recovery-incident-fixtures"
    ),
    verifyExactValue(
      "RECOVERY_INCIDENT_FIXTURE_PACK_FILE_NAME",
      RECOVERY_INCIDENT_FIXTURE_PACK_FILE_NAME,
      "report.json"
    ),
    verifyExactValue(
      "RECOVERY_INCIDENT_FIXTURE_INCIDENTS_DIRECTORY",
      RECOVERY_INCIDENT_FIXTURE_INCIDENTS_DIRECTORY,
      "incidents"
    )
  ];

  return {
    doc,
    source,
    packageScript,
    constants
  };
}

export function verifyDurabilityStewardshipSurface(inputs) {
  const doc = verifyTextContract(
    inputs,
    "docs/process/durability-stewardship.md",
    DURABILITY_STEWARDSHIP_DOC_TOKENS
  );
  const source = verifyTextContract(
    inputs,
    "scripts/maintainers/durability-stewardship.js",
    DURABILITY_STEWARDSHIP_SOURCE_TOKENS
  );
  const packageScript = verifyPackageScript(
    inputs,
    "maintainer:durability:check",
    "node scripts/maintainers/durability-stewardship.js"
  );

  return {
    doc,
    source,
    packageScript
  };
}

export function verifyTempArtifactHygieneSurface(inputs) {
  const doc = verifyTextContract(
    inputs,
    TEMP_ARTIFACT_HYGIENE_GUIDE_PATH,
    TEMP_ARTIFACT_HYGIENE_DOC_TOKENS
  );
  const source = verifyTextContract(
    inputs,
    "scripts/maintainers/temp-artifact-hygiene.js",
    TEMP_ARTIFACT_HYGIENE_SOURCE_TOKENS
  );
  const packageScript = verifyPackageScript(
    inputs,
    "maintainer:temp-hygiene",
    "node scripts/maintainers/temp-artifact-hygiene.js"
  );
  const constants = [
    verifyExactValue(
      "TEMP_ARTIFACT_HYGIENE_GUIDE_PATH",
      TEMP_ARTIFACT_HYGIENE_GUIDE_PATH,
      "docs/process/temp-artifact-hygiene.md"
    ),
    verifyExactValue("DEFAULT_MIN_AGE_MINUTES", DEFAULT_MIN_AGE_MINUTES, 10),
    verifyExactValue(
      "VERIFY_KEEP_CARGO_TARGET_DIR_ENV_VAR",
      VERIFY_KEEP_CARGO_TARGET_DIR_ENV_VAR,
      "VERIFY_KEEP_CARGO_TARGET_DIR"
    )
  ];

  return {
    doc,
    source,
    packageScript,
    constants
  };
}

export function verifyRepoArtifactHygieneSurface(inputs) {
  const doc = verifyTextContract(
    inputs,
    REPO_ARTIFACT_HYGIENE_GUIDE_PATH,
    REPO_ARTIFACT_HYGIENE_DOC_TOKENS
  );
  const source = verifyTextContract(
    inputs,
    "scripts/maintainers/repo-artifact-hygiene.js",
    REPO_ARTIFACT_HYGIENE_SOURCE_TOKENS
  );
  const gitignore = verifyTextContract(inputs, ".gitignore", REPO_ARTIFACT_HYGIENE_GITIGNORE_TOKENS);
  const packageScript = verifyPackageScript(
    inputs,
    "maintainer:artifact-hygiene",
    "node scripts/maintainers/repo-artifact-hygiene.js"
  );
  const constants = [
    verifyExactValue(
      "REPO_ARTIFACT_HYGIENE_GUIDE_PATH",
      REPO_ARTIFACT_HYGIENE_GUIDE_PATH,
      "docs/process/repo-artifact-hygiene.md"
    ),
    verifyExactValue("REPO_ARTIFACT_ROOT", REPO_ARTIFACT_ROOT, "artifacts"),
    verifyExactArray(
      "REPO_RELEASE_OUTPUT_ROOTS",
      REPO_RELEASE_OUTPUT_ROOTS,
      ["release-downloads", "release-publish", "release-witness"]
    ),
    verifyExactArray(
      "REPO_ROOT_TEMP_PREFIXES",
      REPO_ROOT_TEMP_PREFIXES,
      [".tmp-release-witness-"]
    )
  ];

  return {
    doc,
    source,
    gitignore,
    packageScript,
    constants
  };
}

export function verifyDuplicateCopyHygieneSurface(inputs) {
  const doc = verifyTextContract(
    inputs,
    DUPLICATE_COPY_HYGIENE_GUIDE_PATH,
    DUPLICATE_COPY_HYGIENE_DOC_TOKENS
  );
  const source = verifyTextContract(
    inputs,
    "scripts/maintainers/duplicate-copy-hygiene.js",
    DUPLICATE_COPY_HYGIENE_SOURCE_TOKENS
  );
  const packageScript = verifyPackageScript(
    inputs,
    "maintainer:duplicate-copy-hygiene",
    "node scripts/maintainers/duplicate-copy-hygiene.js"
  );
  const constants = [
    verifyExactValue(
      "DUPLICATE_COPY_HYGIENE_GUIDE_PATH",
      DUPLICATE_COPY_HYGIENE_GUIDE_PATH,
      "docs/process/duplicate-copy-hygiene.md"
    ),
    verifyExactArray("DUPLICATE_COPY_SUFFIXES", DUPLICATE_COPY_SUFFIXES, ["2", "3"])
  ];

  return {
    doc,
    source,
    packageScript,
    constants
  };
}

export function verifyValidationReceiptSurface(inputs) {
  const doc = verifyTextContract(
    inputs,
    VALIDATION_RECEIPT_GUIDE_PATH,
    VALIDATION_RECEIPT_DOC_TOKENS
  );
  const source = verifyTextContract(
    inputs,
    "scripts/maintainers/validation-receipts.js",
    VALIDATION_RECEIPT_SOURCE_TOKENS
  );
  const profileCatalog = verifyTextContract(inputs, "scripts/validation-profiles.js", [
    '"maintainer-durability"',
    '"maintainer-temp-hygiene"',
    '"maintainer-repo-artifacts"',
    '"maintainer-rotation"',
    '"docs-and-command-surface"',
    '"codex-local-node-stall"'
  ]);
  const packageScript = verifyPackageScript(
    inputs,
    "maintainer:validation:receipt",
    "node scripts/maintainers/validation-receipts.js"
  );
  const constants = [
    verifyExactValue(
      "VALIDATION_RECEIPT_FORMAT_VERSION",
      VALIDATION_RECEIPT_FORMAT_VERSION,
      1
    ),
    verifyExactValue(
      "VALIDATION_RECEIPT_GUIDE_PATH",
      VALIDATION_RECEIPT_GUIDE_PATH,
      "docs/process/validation-receipts.md"
    )
  ];

  return {
    doc,
    source,
    profileCatalog,
    packageScript,
    constants
  };
}

export function verifyFixtureProvenanceLedgerSurface(inputs) {
  const doc = verifyTextContract(
    inputs,
    FIXTURE_PROVENANCE_LEDGER_GUIDE_PATH,
    FIXTURE_PROVENANCE_LEDGER_DOC_TOKENS
  );
  const source = verifyTextContract(
    inputs,
    "scripts/maintainers/fixture-provenance-ledger.js",
    FIXTURE_PROVENANCE_LEDGER_SOURCE_TOKENS
  );
  const familyCatalog = verifyTextContract(
    inputs,
    "scripts/fixture-provenance-families.js",
    FIXTURE_PROVENANCE_FAMILY_SOURCE_TOKENS
  );
  const packageScript = verifyPackageScript(
    inputs,
    "maintainer:provenance:ledger",
    "node scripts/maintainers/fixture-provenance-ledger.js"
  );
  const constants = [
    verifyExactValue(
      "FIXTURE_PROVENANCE_LEDGER_FORMAT_VERSION",
      FIXTURE_PROVENANCE_LEDGER_FORMAT_VERSION,
      1
    ),
    verifyExactValue(
      "FIXTURE_PROVENANCE_LEDGER_GUIDE_PATH",
      FIXTURE_PROVENANCE_LEDGER_GUIDE_PATH,
      "docs/process/fixture-provenance-ledger.md"
    ),
    verifyExactValue(
      "DEFAULT_FIXTURE_PROVENANCE_LEDGER_OUTPUT_PATH",
      DEFAULT_FIXTURE_PROVENANCE_LEDGER_OUTPUT_PATH,
      "artifacts/fixture-provenance-ledger/report.json"
    )
  ];

  return {
    doc,
    source,
    familyCatalog,
    packageScript,
    constants
  };
}

export function verifyReviewDossierPackSurface(inputs) {
  const doc = verifyTextContract(inputs, REVIEW_DOSSIER_GUIDE_PATH, REVIEW_DOSSIER_DOC_TOKENS);
  const source = verifyTextContract(
    inputs,
    "scripts/maintainers/review-dossier-pack.js",
    REVIEW_DOSSIER_SOURCE_TOKENS
  );
  const packageScript = verifyPackageScript(
    inputs,
    "maintainer:review:dossier",
    "node scripts/maintainers/review-dossier-pack.js"
  );
  const constants = [
    verifyExactValue(
      "REVIEW_DOSSIER_PACK_FORMAT_VERSION",
      REVIEW_DOSSIER_PACK_FORMAT_VERSION,
      1
    ),
    verifyExactValue(
      "REVIEW_DOSSIER_GUIDE_PATH",
      REVIEW_DOSSIER_GUIDE_PATH,
      "docs/process/review-dossier-pack.md"
    ),
    verifyExactValue("REVIEW_DOSSIER_FILE_NAME", REVIEW_DOSSIER_FILE_NAME, "review-dossier.json"),
    verifyExactValue(
      "REVIEW_DOSSIER_SUMMARY_FILE_NAME",
      REVIEW_DOSSIER_SUMMARY_FILE_NAME,
      "review-dossier.md"
    )
  ];

  return {
    doc,
    source,
    packageScript,
    constants
  };
}

export function verifyContinuationStatusSurface(inputs) {
  const docs = Object.entries(CONTINUATION_STATUS_DOC_TOKENS).map(([relativePath, tokens]) =>
    verifyTextContract(inputs, relativePath, tokens)
  );

  return {
    docs
  };
}

export function runEvidenceFreshnessGuard({
  repoRoot = process.cwd(),
  inputs = loadEvidenceFreshnessInputs({ repoRoot })
} = {}) {
  const verifiers = [
    ["rotation-ops-kit-surface", () => verifyRotationOpsKitSurface(inputs)],
    ["maintainer-evidence-guide-surface", () => verifyMaintainerEvidenceGuideSurface(inputs)],
    ["issue-kit-artifact-map", () => verifyIssueKitArtifactMap(inputs)],
    ["release-witness-artifact-map", () => verifyReleaseWitnessArtifactMap(inputs)],
    ["recovery-drill-artifact-map", () => verifyRecoveryDrillArtifactMap(inputs)],
    ["durability-stewardship-surface", () => verifyDurabilityStewardshipSurface(inputs)],
    ["temp-artifact-hygiene-surface", () => verifyTempArtifactHygieneSurface(inputs)],
    ["repo-artifact-hygiene-surface", () => verifyRepoArtifactHygieneSurface(inputs)],
    ["duplicate-copy-hygiene-surface", () => verifyDuplicateCopyHygieneSurface(inputs)],
    ["validation-receipt-surface", () => verifyValidationReceiptSurface(inputs)],
    ["fixture-provenance-ledger-surface", () => verifyFixtureProvenanceLedgerSurface(inputs)],
    ["review-dossier-pack-surface", () => verifyReviewDossierPackSurface(inputs)],
    ["recovery-incident-fixture-artifact-map", () =>
      verifyRecoveryIncidentFixtureArtifactMap(inputs)
    ],
    ["continuation-status-surface", () => verifyContinuationStatusSurface(inputs)]
  ];
  const checks = [];

  for (const [id, verifier] of verifiers) {
    try {
      checks.push({
        id,
        status: "ok",
        detail: verifier()
      });
    } catch (error) {
      checks.push({
        id,
        status: "failed",
        message: error instanceof Error ? error.message : String(error)
      });
    }
  }

  return {
    status: checks.some((check) => check.status === "failed") ? "failed" : "ok",
    checkedFiles: REQUIRED_PATHS,
    checks
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = runEvidenceFreshnessGuard();
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== "ok") {
    process.exit(1);
  }
}
