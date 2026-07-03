#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const REQUIRED_SHELL_SCRIPTS = Object.freeze(["scripts/verify-local.sh"]);

const REQUIRED_PACKAGE_SCRIPTS = Object.freeze([
  {
    name: "contributor:validation:sandbox",
    command: "node scripts/contributors/validation-sandbox.js"
  },
  {
    name: "contributor:starter:check",
    command: "node scripts/contributors/starter-kit.js"
  },
  {
    name: "fixtures:transfer:refresh",
    command:
      "cargo run --manifest-path src-tauri/Cargo.toml --bin transfer-fixtures -- refresh --force"
  },
  {
    name: "fixtures:transfer:smoke",
    command: "cargo run --manifest-path src-tauri/Cargo.toml --bin transfer-fixtures -- smoke"
  },
  {
    name: "compatibility:matrix:run",
    command:
      "cargo run --manifest-path src-tauri/Cargo.toml --bin compatibility-matrix -- run --force"
  },
  {
    name: "performance:gates:run",
    command:
      "cargo run --manifest-path src-tauri/Cargo.toml --bin performance-gates -- run --refresh --force"
  },
  {
    name: "maintainer:recovery:fixtures",
    command: "node scripts/maintainers/recovery-incident-fixtures.js"
  }
]);

const VERIFY_LOCAL_VALIDATION_SANDBOX_REQUIREMENT = Object.freeze({
  path: "scripts/verify-local.sh",
  requiredTokens: Object.freeze([
    "scripts/contributors/*.js",
    "scripts/contributors/validation-sandbox.test.js"
  ])
});

const VALIDATION_PROFILES = Object.freeze([
  {
    id: "docs-and-command-surface",
    title: "Docs and command-surface drift",
    commands: Object.freeze([
      "npm run contributor:validation:sandbox",
      "npm run contributor:starter:check"
    ]),
    evidencePaths: Object.freeze(["JSON printed to stdout"]),
    stopAndAsk: Object.freeze([
      "Do not widen maintainer-only command scope just to make docs easier."
    ])
  },
  {
    id: "fixture-refresh",
    title: "Public fixture refresh and smoke",
    commands: Object.freeze([
      "npm run fixtures:transfer:refresh",
      "npm run fixtures:transfer:smoke"
    ]),
    evidencePaths: Object.freeze(["artifacts/transfer-fixtures/catalog.json"]),
    stopAndAsk: Object.freeze([
      "Stop if the change needs a private workspace, bundle, or attachment blob."
    ])
  },
  {
    id: "evidence-rerun",
    title: "Public-safe evidence reruns",
    commands: Object.freeze([
      "npm run compatibility:matrix:run",
      "npm run performance:gates:run",
      "npm run maintainer:recovery:fixtures"
    ]),
    evidencePaths: Object.freeze([
      "artifacts/compatibility-matrix/report.json",
      "artifacts/performance-gates/report.json",
      "artifacts/recovery-incident-fixtures/report.json"
    ]),
    stopAndAsk: Object.freeze([
      "Stop before recovery drill, release, signing, notarization, or publish-state tooling."
    ])
  },
  {
    id: "closeout",
    title: "Baseline repo closeout",
    commands: Object.freeze(["./scripts/verify-local.sh"]),
    evidencePaths: Object.freeze(["command output", "failing step name, if any"]),
    stopAndAsk: Object.freeze([
      "Do not bypass the baseline verifier for broad changes without maintainer agreement."
    ])
  }
]);

const PRIMARY_DOC_REQUIREMENTS = Object.freeze([
  {
    path: "CONTRIBUTING.md",
    requiredTokens: Object.freeze([
      "docs/contributors/validation-sandbox.md",
      "npm run contributor:validation:sandbox",
      "maintainer:recovery:drill",
      "release-prefixed commands"
    ])
  },
  {
    path: "docs/contributors/starter-kit.md",
    requiredTokens: Object.freeze([
      "docs/contributors/validation-sandbox.md",
      "npm run contributor:validation:sandbox",
      "validation profile",
      "npm run maintainer:recovery:fixtures"
    ])
  },
  {
    path: "docs/contributors/validation-sandbox.md",
    requiredTokens: Object.freeze([
      "./scripts/verify-local.sh",
      "npm run contributor:validation:sandbox",
      "npm run contributor:starter:check",
      "npm run fixtures:transfer:refresh",
      "npm run fixtures:transfer:smoke",
      "npm run compatibility:matrix:run",
      "npm run performance:gates:run",
      "npm run maintainer:recovery:fixtures",
      "artifacts/transfer-fixtures/catalog.json",
      "artifacts/compatibility-matrix/report.json",
      "artifacts/performance-gates/report.json",
      "artifacts/recovery-incident-fixtures/report.json",
      "maintainer:recovery:drill",
      "release-prefixed commands"
    ])
  }
]);

const LINKED_DOC_REQUIREMENTS = Object.freeze([
  {
    path: "docs/maintainers/handoff-pack.md",
    requiredTokens: Object.freeze([
      "Does the contributor validation sandbox still match the docs?",
      "npm run contributor:validation:sandbox",
      "../contributors/validation-sandbox.md",
      "../process/local-validation.md"
    ])
  },
  {
    path: "docs/maintainers/ops-kit.md",
    requiredTokens: Object.freeze([
      "Contributor validation sandbox drift",
      "npm run contributor:validation:sandbox",
      "../contributors/validation-sandbox.md"
    ])
  },
  {
    path: "docs/maintainers/issue-triage.md",
    requiredTokens: Object.freeze([
      "Contributor-safe validation route is unclear or docs disagree",
      "npm run contributor:validation:sandbox",
      "../contributors/validation-sandbox.md"
    ])
  },
  {
    path: "docs/process/local-validation.md",
    requiredTokens: Object.freeze([
      "focused command contract: `npm run contributor:validation:sandbox`",
      "focused test coverage: `node --test scripts/contributors/validation-sandbox.test.js`",
      "baseline repo verifier: `./scripts/verify-local.sh`",
      "`npm run contributor:validation:sandbox` for Sprint 55"
    ])
  }
]);

const REQUIRED_DOC_FILES = Object.freeze([
  ...PRIMARY_DOC_REQUIREMENTS.map((requirement) => requirement.path),
  ...LINKED_DOC_REQUIREMENTS.map((requirement) => requirement.path)
]);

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
    fail(`Repo is missing required contributor sandbox file: ${relativePath}`);
  }

  return text;
}

function unexpectedFailureResult(error) {
  return {
    status: "failed",
    checkedFiles: CHECKED_FILES,
    checks: [
      {
        id: "contributor-validation-sandbox-check",
        status: "failed",
        message: error instanceof Error ? error.message : String(error)
      }
    ]
  };
}

export function loadContributorValidationSandboxInputs({
  repoRoot = process.cwd()
} = {}) {
  const textRequirements = [
    VERIFY_LOCAL_VALIDATION_SANDBOX_REQUIREMENT,
    ...PRIMARY_DOC_REQUIREMENTS,
    ...LINKED_DOC_REQUIREMENTS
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

export function verifyContributorValidationCommandSurface(inputs) {
  const missingShellScripts = REQUIRED_SHELL_SCRIPTS.filter(
    (relativePath) => !fs.existsSync(repoPath(inputs.repoRoot, relativePath))
  );
  if (missingShellScripts.length > 0) {
    fail(
      `Repo is missing required contributor sandbox shell scripts: ${missingShellScripts.join(", ")}`
    );
  }

  const missingPackageScripts = REQUIRED_PACKAGE_SCRIPTS.filter(
    ({ name }) => !inputs.packageManifest.scripts?.[name]
  ).map(({ name }) => name);
  if (missingPackageScripts.length > 0) {
    fail(
      `package.json is missing required contributor sandbox scripts: ${missingPackageScripts.join(", ")}`
    );
  }

  const driftedPackageScripts = REQUIRED_PACKAGE_SCRIPTS.filter(
    ({ name, command }) => inputs.packageManifest.scripts?.[name] !== command
  );
  if (driftedPackageScripts.length > 0) {
    fail(
      `package.json contributor sandbox scripts drifted from the documented contract: ${driftedPackageScripts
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
    })),
    validationProfiles: VALIDATION_PROFILES
  };
}

export function verifyContributorValidationBaselineCoverage(inputs) {
  const scriptText = requireText(inputs, VERIFY_LOCAL_VALIDATION_SANDBOX_REQUIREMENT.path);

  for (const token of VERIFY_LOCAL_VALIDATION_SANDBOX_REQUIREMENT.requiredTokens) {
    assertTextIncludes(
      scriptText,
      token,
      VERIFY_LOCAL_VALIDATION_SANDBOX_REQUIREMENT.path
    );
  }

  return {
    path: VERIFY_LOCAL_VALIDATION_SANDBOX_REQUIREMENT.path,
    requiredTokens: VERIFY_LOCAL_VALIDATION_SANDBOX_REQUIREMENT.requiredTokens
  };
}

export function verifyContributorValidationDocInventory(inputs) {
  const missingDocFiles = REQUIRED_DOC_FILES.filter(
    (relativePath) => !fs.existsSync(repoPath(inputs.repoRoot, relativePath))
  );
  if (missingDocFiles.length > 0) {
    fail(`Repo is missing required contributor sandbox docs: ${missingDocFiles.join(", ")}`);
  }

  return {
    primaryDocs: PRIMARY_DOC_REQUIREMENTS.map((requirement) => ({
      path: requirement.path,
      requiredTokenCount: requirement.requiredTokens.length
    })),
    linkedDocs: LINKED_DOC_REQUIREMENTS.map((requirement) => ({
      path: requirement.path,
      requiredTokenCount: requirement.requiredTokens.length
    }))
  };
}

export function verifyContributorValidationDocs(inputs) {
  for (const requirement of PRIMARY_DOC_REQUIREMENTS) {
    const text = requireText(inputs, requirement.path);

    for (const token of requirement.requiredTokens) {
      assertTextIncludes(text, token, requirement.path);
    }
  }

  return {
    primaryDocs: PRIMARY_DOC_REQUIREMENTS.map((requirement) => ({
      path: requirement.path,
      requiredTokens: requirement.requiredTokens
    }))
  };
}

export function verifyLinkedContributorValidationDocs(inputs) {
  for (const requirement of LINKED_DOC_REQUIREMENTS) {
    const text = requireText(inputs, requirement.path);

    for (const token of requirement.requiredTokens) {
      assertTextIncludes(text, token, requirement.path);
    }
  }

  return {
    linkedDocs: LINKED_DOC_REQUIREMENTS.map((requirement) => ({
      path: requirement.path,
      requiredTokens: requirement.requiredTokens
    }))
  };
}

export function runContributorValidationSandboxCheck({
  repoRoot = process.cwd(),
  inputs
} = {}) {
  const loadedInputs = inputs ?? loadContributorValidationSandboxInputs({ repoRoot });
  const verifiers = [
    [
      "contributor-validation-command-surface",
      () => verifyContributorValidationCommandSurface(loadedInputs)
    ],
    [
      "contributor-validation-baseline-coverage",
      () => verifyContributorValidationBaselineCoverage(loadedInputs)
    ],
    [
      "contributor-validation-doc-inventory",
      () => verifyContributorValidationDocInventory(loadedInputs)
    ],
    [
      "contributor-validation-doc-guardrails",
      () => verifyContributorValidationDocs(loadedInputs)
    ],
    [
      "contributor-validation-linked-doc-guardrails",
      () => verifyLinkedContributorValidationDocs(loadedInputs)
    ]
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
      return runContributorValidationSandboxCheck();
    } catch (error) {
      return unexpectedFailureResult(error);
    }
  })();

  console.log(JSON.stringify(result, null, 2));
  if (result.status !== "ok") {
    process.exit(1);
  }
}
