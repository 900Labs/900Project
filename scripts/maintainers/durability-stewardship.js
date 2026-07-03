#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const PACKAGE_JSON_PATH = "package.json";
export const DURABILITY_GUIDE_PATH = "docs/process/durability-stewardship.md";

const REQUIRED_TEXT_FILES = Object.freeze([
  DURABILITY_GUIDE_PATH,
  "docs/architecture/backup-export-import-and-merge.md",
  "docs/process/recovery-durability-drill.md",
  "docs/process/compatibility-matrix.md",
  "docs/process/support-bundles.md",
  "docs/process/workspace-integrity-audits.md",
  "docs/maintainers/issue-reproduction-kits.md",
  "docs/maintainers/issue-triage.md"
]);

const REQUIRED_PATHS = Object.freeze([
  PACKAGE_JSON_PATH,
  ...REQUIRED_TEXT_FILES
]);

const PORTABLE_STATE_OWNER_TOKENS = Object.freeze({
  "docs/architecture/backup-export-import-and-merge.md": Object.freeze([
    "SQLite's online backup API",
    "attachment durability is still proven through `.900proj` bundle export/import plus integrity-audit evidence"
  ]),
  "docs/process/support-bundles.md": Object.freeze([
    "The support bundle is not a backup and it is not importable."
  ]),
  "docs/process/workspace-integrity-audits.md": Object.freeze([
    "Run integrity audit",
    "prune_orphan_attachment_blobs"
  ]),
  "docs/maintainers/issue-triage.md": Object.freeze([
    "Keep issue evidence scrubbed of workspace content, attachment blobs, secrets, and maintainer-local absolute paths."
  ])
});

const RECOVERY_AND_COMPATIBILITY_OWNER_TOKENS = Object.freeze({
  "docs/process/recovery-durability-drill.md": Object.freeze([
    "npm run maintainer:recovery:drill",
    "artifacts/recovery-drill/report.json",
    "artifacts/recovery-drill/compatibility-matrix/report.json"
  ]),
  "docs/process/compatibility-matrix.md": Object.freeze([
    "npm run compatibility:matrix:run",
    "artifacts/compatibility-matrix/",
    "report.json"
  ])
});

const ISSUE_SAFE_OWNER_TOKENS = Object.freeze({
  "docs/process/support-bundles.md": Object.freeze([
    "The support bundle is not a backup and it is not importable.",
    "release-publish/release-evidence-ledger.json",
    "artifacts/transfer-fixtures/catalog.json",
    "artifacts/performance-gates/report.json"
  ]),
  "docs/maintainers/issue-reproduction-kits.md": Object.freeze([
    "npm run maintainer:issue-kit --",
    "--support-bundle /absolute/path/to/exported.support-bundle.json",
    "--output-dir /tmp/900project-issue-kit",
    "issue-summary.md",
    "issue-reproduction-kit.json",
    "evidence/support-bundle/support-bundle.json",
    "artifacts/compatibility-matrix/report.json"
  ]),
  "docs/maintainers/issue-triage.md": Object.freeze([
    "Need a public-safe support artifact for an issue or maintainer handoff",
    "Need one issue-ready public-safe handoff folder"
  ])
});

const CHECKED_FILES = Object.freeze([
  PACKAGE_JSON_PATH,
  ...REQUIRED_TEXT_FILES
]);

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
    inputs.pathExistsByPath[relativePath] === true,
    `Missing required repo path: ${relativePath}`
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

function verifyOwnerContracts(inputs, ownerTokenMap) {
  return Object.entries(ownerTokenMap).map(([relativePath, tokens]) =>
    verifyTextContract(inputs, relativePath, tokens)
  );
}

export function loadDurabilityStewardshipInputs({ repoRoot = process.cwd() } = {}) {
  const pathExistsByPath = Object.create(null);
  const fileTextByPath = Object.create(null);

  for (const relativePath of REQUIRED_PATHS) {
    pathExistsByPath[relativePath] = fs.existsSync(repoPath(repoRoot, relativePath));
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
    fileTextByPath
  };
}

export function verifyDurabilityCommandSurface(inputs) {
  const packageScript = verifyPackageScript(
    inputs,
    "maintainer:durability:check",
    "node scripts/maintainers/durability-stewardship.js"
  );
  const guide = verifyTextContract(inputs, DURABILITY_GUIDE_PATH, [
    "npm run maintainer:durability:check",
    "node --test scripts/maintainers/durability-stewardship.test.js"
  ]);

  return {
    packageScript,
    guide
  };
}

export function verifyPortableStateBoundary(inputs) {
  const owners = verifyOwnerContracts(inputs, PORTABLE_STATE_OWNER_TOKENS);
  const guide = verifyTextContract(inputs, DURABILITY_GUIDE_PATH, [
    "portable-state durability",
    "local machine troubleshooting",
    "SQLite's online backup API",
    "attachment durability is still proven through `.900proj` bundle export/import plus integrity-audit evidence",
    "The support bundle is not a backup and it is not importable.",
    "Run integrity audit",
    "prune_orphan_attachment_blobs",
    "../maintainers/issue-triage.md",
    "No cloud backup or sync contract is implied here."
  ]);

  return {
    owners,
    guide
  };
}

export function verifyRecoveryVerificationCadence(inputs) {
  const owners = verifyOwnerContracts(inputs, RECOVERY_AND_COMPATIBILITY_OWNER_TOKENS);
  const guide = verifyTextContract(inputs, DURABILITY_GUIDE_PATH, [
    "After any change to workspace migrations, bundle import/export, backup flow, or attachment durability",
    "Before deleting the previous known-good durable set",
    "npm run compatibility:matrix:run",
    "artifacts/compatibility-matrix/report.json",
    "npm run maintainer:recovery:drill",
    "artifacts/recovery-drill/report.json",
    "artifacts/recovery-drill/compatibility-matrix/report.json"
  ]);

  return {
    owners,
    guide
  };
}

export function verifyIssueSafeArtifactRetention(inputs) {
  const owners = verifyOwnerContracts(inputs, ISSUE_SAFE_OWNER_TOKENS);
  const guide = verifyTextContract(inputs, DURABILITY_GUIDE_PATH, [
    "npm run maintainer:issue-kit -- --support-bundle /absolute/path/to/exported.support-bundle.json --output-dir /tmp/900project-issue-kit",
    "issue-summary.md",
    "issue-reproduction-kit.json",
    "evidence/support-bundle/support-bundle.json",
    "release-publish/release-evidence-ledger.json",
    "artifacts/transfer-fixtures/catalog.json",
    "artifacts/performance-gates/report.json",
    "artifacts/compatibility-matrix/report.json",
    "artifacts/recovery-drill/report.json",
    "artifacts/recovery-incident-fixtures/report.json",
    "Do not retain live workspace databases, attachment blobs, or `.900proj` bundles inside public-safe troubleshooting artifacts."
  ]);

  return {
    owners,
    guide
  };
}

export function runDurabilityStewardshipCheck({
  repoRoot = process.cwd(),
  inputs = loadDurabilityStewardshipInputs({ repoRoot })
} = {}) {
  const checks = [
    ["durability-command-surface", () => verifyDurabilityCommandSurface(inputs)],
    ["portable-state-boundary", () => verifyPortableStateBoundary(inputs)],
    ["recovery-verification-cadence", () => verifyRecoveryVerificationCadence(inputs)],
    ["issue-safe-artifact-retention", () => verifyIssueSafeArtifactRetention(inputs)]
  ].map(([id, runCheck]) => {
    try {
      return {
        id,
        status: "ok",
        detail: runCheck()
      };
    } catch (error) {
      return {
        id,
        status: "failed",
        message: error instanceof Error ? error.message : String(error)
      };
    }
  });

  return {
    status: checks.every((check) => check.status === "ok") ? "ok" : "failed",
    checkedFiles: [...CHECKED_FILES],
    checks
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = runDurabilityStewardshipCheck({ repoRoot: process.cwd() });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  if (result.status !== "ok") {
    process.exitCode = 1;
  }
}
