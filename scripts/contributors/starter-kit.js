#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const REQUIRED_SHELL_SCRIPTS = Object.freeze(["scripts/verify-local.sh"]);

const REQUIRED_PACKAGE_SCRIPTS = Object.freeze([
  {
    name: "contributor:starter:check",
    command: "node scripts/contributors/starter-kit.js"
  },
  {
    name: "fixtures:transfer:refresh",
    command: "cargo run --manifest-path src-tauri/Cargo.toml --bin transfer-fixtures -- refresh --force"
  },
  {
    name: "fixtures:transfer:smoke",
    command: "cargo run --manifest-path src-tauri/Cargo.toml --bin transfer-fixtures -- smoke"
  },
  {
    name: "compatibility:matrix:run",
    command: "cargo run --manifest-path src-tauri/Cargo.toml --bin compatibility-matrix -- run --force"
  },
  {
    name: "performance:gates:run",
    command: "cargo run --manifest-path src-tauri/Cargo.toml --bin performance-gates -- run --refresh --force"
  },
  {
    name: "maintainer:issue-kit",
    command: "node scripts/maintainers/issue-reproduction-kit.js"
  }
]);

const VERIFY_LOCAL_CONTRIBUTOR_COVERAGE_REQUIREMENT = Object.freeze({
  path: "scripts/verify-local.sh",
  requiredTokens: Object.freeze([
    "scripts/contributors/*.js",
    "scripts/contributors/starter-kit.test.js"
  ])
});

// Keep the contributor lane inventory in one place so future doc updates stay local.
const PRIMARY_CONTRIBUTOR_DOC_REQUIREMENTS = Object.freeze([
  {
    path: "CONTRIBUTING.md",
    requiredTokens: Object.freeze([
      "docs/contributors/starter-kit.md",
      "docs/contributors/validation-sandbox.md",
      "./scripts/verify-local.sh",
      "npm run contributor:validation:sandbox",
      "signing, notarization, publish, or release-secret workflows",
      "private user workspaces, private `.900proj` bundles, or attachment blobs",
      "runtime capability scope, updater gating, or workflow secret boundaries"
    ])
  },
  {
    path: "docs/contributors/starter-kit.md",
    requiredTokens: Object.freeze([
      "docs/contributors/validation-sandbox.md",
      "npm run contributor:validation:sandbox",
      "validation profile",
      "./scripts/verify-local.sh",
      "npm run fixtures:transfer:refresh",
      "npm run fixtures:transfer:smoke",
      "npm run compatibility:matrix:run",
      "npm run performance:gates:run",
      "npm run contributor:starter:check",
      "npm run maintainer:issue-kit -- --support-bundle <path> --output-dir <dir>",
      "after a maintainer has already exported a reviewed support bundle",
      "release credentials, signing keys, notarization inputs, or GitHub publish tokens",
      "live release publication, draft-release edits, or updater-manifest publication",
      "private `.900proj` bundle, or attachment blob",
      "workflow secret boundaries"
    ])
  }
]);

const LINKED_CONTRIBUTOR_DOC_REQUIREMENTS = Object.freeze([
  {
    path: "docs/maintainers/handoff-pack.md",
    requiredTokens: Object.freeze([
      "Does the contributor-safe first-change lane still match the docs?",
      "npm run contributor:starter:check",
      "../contributors/starter-kit.md",
      "../process/local-validation.md"
    ])
  },
  {
    path: "docs/process/local-validation.md",
    requiredTokens: Object.freeze([
      "focused command contract: `npm run contributor:starter:check`",
      "focused test coverage: `node --test scripts/contributors/starter-kit.test.js`",
      "baseline repo verifier: `./scripts/verify-local.sh`",
      "`npm run contributor:starter:check` for Sprint 52"
    ])
  }
]);

const LINKED_SUPPORT_DOCS = Object.freeze([
  "docs/maintainers/handoff-pack.md",
  "docs/maintainers/issue-reproduction-kits.md",
  "docs/process/local-validation.md",
  "docs/process/transfer-fixtures.md",
  "docs/process/compatibility-matrix.md",
  "docs/process/performance-gates.md"
]);

const REQUIRED_DOC_FILES = Object.freeze(
  [
    ...PRIMARY_CONTRIBUTOR_DOC_REQUIREMENTS.map((requirement) => requirement.path),
    ...LINKED_SUPPORT_DOCS
  ]
);

const CHECKED_FILES = Object.freeze([
  "package.json",
  ...REQUIRED_SHELL_SCRIPTS,
  ...REQUIRED_DOC_FILES
]);

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function readOptionalText(filePath) {
  if (!fs.existsSync(filePath)) {
    return null;
  }

  return fs.readFileSync(filePath, "utf8");
}

function fail(message) {
  throw new Error(message);
}

function repoPath(repoRoot, relativePath) {
  return path.join(repoRoot, relativePath);
}

function assertTextIncludes(text, token, label) {
  if (!text.includes(token)) {
    fail(`${label} is missing required reference: ${token}`);
  }
}

function requireText(inputs, relativePath) {
  const text = inputs.textByPath[relativePath];
  if (typeof text !== "string") {
    fail(`Repo is missing required contributor guardrail file: ${relativePath}`);
  }

  return text;
}

function unexpectedFailureResult(error) {
  return {
    status: "failed",
    checkedFiles: CHECKED_FILES,
    checks: [
      {
        id: "contributor-starter-check",
        status: "failed",
        message: error instanceof Error ? error.message : String(error)
      }
    ]
  };
}

export function loadContributorStarterInputs({ repoRoot = process.cwd() } = {}) {
  const textRequirements = [
    VERIFY_LOCAL_CONTRIBUTOR_COVERAGE_REQUIREMENT,
    ...PRIMARY_CONTRIBUTOR_DOC_REQUIREMENTS,
    ...LINKED_CONTRIBUTOR_DOC_REQUIREMENTS
  ];

  return {
    repoRoot,
    packageManifest: readJson(repoPath(repoRoot, "package.json")),
    textByPath: Object.fromEntries(
      textRequirements.map((requirement) => [
        requirement.path,
        readOptionalText(repoPath(repoRoot, requirement.path))
      ])
    )
  };
}

export function verifyContributorCommandSurface(inputs) {
  const missingShellScripts = REQUIRED_SHELL_SCRIPTS.filter(
    (relativePath) => !fs.existsSync(repoPath(inputs.repoRoot, relativePath))
  );
  if (missingShellScripts.length > 0) {
    fail(
      `Repo is missing required contributor shell scripts: ${missingShellScripts.join(", ")}`
    );
  }

  const missingPackageScripts = REQUIRED_PACKAGE_SCRIPTS.filter(
    ({ name }) => !inputs.packageManifest.scripts?.[name]
  ).map(({ name }) => name);
  if (missingPackageScripts.length > 0) {
    fail(
      `package.json is missing required contributor scripts: ${missingPackageScripts.join(", ")}`
    );
  }

  const driftedPackageScripts = REQUIRED_PACKAGE_SCRIPTS.filter(
    ({ name, command }) => inputs.packageManifest.scripts?.[name] !== command
  );
  if (driftedPackageScripts.length > 0) {
    fail(
      `package.json contributor scripts drifted from the documented command contract: ${driftedPackageScripts
        .map(
          ({ name, command }) =>
            `${name} expected "${command}" but found "${inputs.packageManifest.scripts?.[name]}"`
        )
        .join("; ")}`
    );
  }

  return {
    packageManifestPath: "package.json",
    shellScripts: REQUIRED_SHELL_SCRIPTS,
    packageScripts: REQUIRED_PACKAGE_SCRIPTS.map(({ name, command }) => ({
      name,
      command,
      manifestCommand: inputs.packageManifest.scripts[name]
    }))
  };
}

export function verifyContributorBaselineValidationCoverage(inputs) {
  const scriptText = requireText(inputs, VERIFY_LOCAL_CONTRIBUTOR_COVERAGE_REQUIREMENT.path);

  for (const token of VERIFY_LOCAL_CONTRIBUTOR_COVERAGE_REQUIREMENT.requiredTokens) {
    assertTextIncludes(scriptText, token, VERIFY_LOCAL_CONTRIBUTOR_COVERAGE_REQUIREMENT.path);
  }

  return {
    path: VERIFY_LOCAL_CONTRIBUTOR_COVERAGE_REQUIREMENT.path,
    requiredTokens: VERIFY_LOCAL_CONTRIBUTOR_COVERAGE_REQUIREMENT.requiredTokens
  };
}

export function verifyContributorDocInventory(inputs) {
  const missingDocFiles = REQUIRED_DOC_FILES.filter(
    (relativePath) => !fs.existsSync(repoPath(inputs.repoRoot, relativePath))
  );
  if (missingDocFiles.length > 0) {
    fail(`Repo is missing required contributor docs: ${missingDocFiles.join(", ")}`);
  }

  return {
    primaryDocs: PRIMARY_CONTRIBUTOR_DOC_REQUIREMENTS.map((requirement) => ({
      path: requirement.path,
      requiredTokenCount: requirement.requiredTokens.length
    })),
    linkedContributorDocs: LINKED_CONTRIBUTOR_DOC_REQUIREMENTS.map((requirement) => ({
      path: requirement.path,
      requiredTokenCount: requirement.requiredTokens.length
    })),
    linkedSupportDocs: LINKED_SUPPORT_DOCS
  };
}

export function verifyContributorDocs(inputs) {
  for (const requirement of PRIMARY_CONTRIBUTOR_DOC_REQUIREMENTS) {
    const text = requireText(inputs, requirement.path);

    for (const token of requirement.requiredTokens) {
      assertTextIncludes(text, token, requirement.path);
    }
  }

  return {
    primaryDocs: PRIMARY_CONTRIBUTOR_DOC_REQUIREMENTS.map((requirement) => ({
      path: requirement.path,
      requiredTokens: requirement.requiredTokens
    }))
  };
}

export function verifyLinkedContributorDocs(inputs) {
  for (const requirement of LINKED_CONTRIBUTOR_DOC_REQUIREMENTS) {
    const text = requireText(inputs, requirement.path);

    for (const token of requirement.requiredTokens) {
      assertTextIncludes(text, token, requirement.path);
    }
  }

  return {
    linkedDocs: LINKED_CONTRIBUTOR_DOC_REQUIREMENTS.map((requirement) => ({
      path: requirement.path,
      requiredTokens: requirement.requiredTokens
    }))
  };
}

export function runContributorStarterCheck({ repoRoot = process.cwd(), inputs } = {}) {
  const loadedInputs = inputs ?? loadContributorStarterInputs({ repoRoot });
  const verifiers = [
    ["contributor-safe-command-surface", () => verifyContributorCommandSurface(loadedInputs)],
    [
      "contributor-safe-baseline-validation-coverage",
      () => verifyContributorBaselineValidationCoverage(loadedInputs)
    ],
    ["contributor-safe-doc-inventory", () => verifyContributorDocInventory(loadedInputs)],
    ["contributor-safe-doc-guardrails", () => verifyContributorDocs(loadedInputs)],
    ["contributor-safe-linked-doc-guardrails", () => verifyLinkedContributorDocs(loadedInputs)]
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
    checkedFiles: CHECKED_FILES,
    checks
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = (() => {
    try {
      return runContributorStarterCheck();
    } catch (error) {
      return unexpectedFailureResult(error);
    }
  })();

  console.log(JSON.stringify(result, null, 2));
  if (result.status !== "ok") {
    process.exit(1);
  }
}
