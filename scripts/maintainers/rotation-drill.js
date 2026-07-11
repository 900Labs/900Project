#!/usr/bin/env node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { readSafeJson, readSafeText } from "../public-safe-artifacts.js";

import {
  buildIssueReproductionKit,
  DEFAULT_EVIDENCE_CATEGORIES,
  ISSUE_KIT_FILE_NAME,
  ISSUE_SUMMARY_FILE_NAME,
  SUPPORT_BUNDLE_COPY_NAME
} from "./issue-reproduction-kit.js";

const REQUIRED_SHELL_SCRIPTS = Object.freeze([
  "scripts/verify-local.sh",
  "scripts/merge-sprint-pr.sh"
]);

const REQUIRED_PACKAGE_SCRIPTS = Object.freeze([
  "contributor:starter:check",
  "contributor:validation:sandbox",
  "maintainer:durability:check",
  "maintainer:evidence:freshness",
  "maintainer:issue-kit",
  "maintainer:provenance:ledger",
  "maintainer:review:dossier",
  "maintainer:temp-hygiene",
  "maintainer:artifact-hygiene",
  "maintainer:recovery:drill",
  "maintainer:recovery:fixtures",
  "maintainer:rotation:drill",
  "maintainer:validation:receipt",
  "fixtures:transfer:refresh",
  "fixtures:transfer:smoke",
  "compatibility:matrix:run",
  "performance:gates:run",
  "release:boundary",
  "release:ledger",
  "release:publish:assets",
  "release:verify:publish",
  "release:witness"
]);

const REQUIRED_DOC_FILES = Object.freeze([
  "docs/contributors/starter-kit.md",
  "docs/contributors/validation-sandbox.md",
  "docs/maintainers/handoff-pack.md",
  "docs/maintainers/issue-reproduction-kits.md",
  "docs/maintainers/issue-triage.md",
  "docs/maintainers/ops-kit.md",
  "docs/maintainers/rotation-drill.md",
  "docs/process/durability-stewardship.md",
  "docs/process/fixture-provenance-ledger.md",
  "docs/process/repo-artifact-hygiene.md",
  "docs/process/review-dossier-pack.md",
  "docs/process/temp-artifact-hygiene.md",
  "docs/process/validation-receipts.md",
  "docs/process/release-witness-pack.md",
  "docs/process/recovery-durability-drill.md",
  "docs/process/recovery-incident-fixtures.md",
  "docs/sprints/sprint-49-issue-reproduction-kits.md",
  "docs/sprints/sprint-50-release-witness-and-provenance-pack.md",
  "docs/sprints/sprint-51-recovery-and-durability-drill.md",
  "docs/sprints/sprint-54-recovery-incident-fixture-pack.md",
  "docs/sprints/sprint-55-contributor-validation-sandbox.md",
  "docs/sprints/sprint-57-validation-profiles-and-evidence-receipts.md",
  "docs/sprints/sprint-58-fixture-provenance-ledger.md",
  "docs/sprints/sprint-59-public-review-dossier-pack.md",
  "docs/sprints/sprint-48-maintainer-rotation-drill-and-ops-kit.md",
  "docs/process/local-validation.md",
  "docs/process/transfer-fixtures.md",
  "docs/process/performance-gates.md",
  "docs/process/support-bundles.md",
  "docs/process/workspace-integrity-audits.md",
  "docs/process/compatibility-matrix.md",
  "docs/process/release-boundary-regressions.md",
  "docs/process/release.md",
  "docs/process/release-rollback-drill.md",
  "docs/process/sprint-workflow.md",
  "docs/roadmaps/post-v1.1-additional-scope-plan.md"
]);

const OPS_KIT_REQUIRED_TOKENS = Object.freeze([
  "./scripts/verify-local.sh",
  "npm run maintainer:temp-hygiene",
  "npm run maintainer:artifact-hygiene",
  "npm run contributor:starter:check",
  "npm run contributor:validation:sandbox",
  "npm run maintainer:issue-kit",
  "npm run maintainer:recovery:drill",
  "npm run maintainer:durability:check",
  "npm run maintainer:validation:receipt -- --profile <id> --output-path <path>",
  "npm run maintainer:provenance:ledger",
  "npm run maintainer:review:dossier -- --validation-receipt <path> --issue-kit-dir <dir> --output-dir <dir>",
  "npm run maintainer:recovery:fixtures",
  "npm run fixtures:transfer:smoke",
  "npm run performance:gates:run",
  "npm run compatibility:matrix:run",
  "npm run release:boundary",
  "npm run release:witness",
  "npm run release:verify:publish",
  "./scripts/merge-sprint-pr.sh",
  "Issue reproduction kits",
  "Contributor validation sandbox",
  "Support bundles",
  "Workspace integrity audits",
  "Recovery and durability drill",
  "Durability stewardship guide",
  "Validation receipts",
  "Fixture provenance ledger",
  "Review dossier pack",
  "Recovery incident fixtures",
  "release-publish/release-evidence-ledger.json",
  "release-witness/release-witness.json",
  "artifacts/recovery-drill/report.json",
  "artifacts/compatibility-matrix/report.json",
  "review-dossier.json",
  "review-dossier.md",
  "artifacts/recovery-incident-fixtures/report.json"
]);

const ROTATION_DRILL_REQUIRED_TOKENS = Object.freeze([
  "npm run maintainer:rotation:drill",
  "npm run maintainer:temp-hygiene",
  "npm run maintainer:artifact-hygiene",
  "npm run contributor:starter:check",
  "npm run contributor:validation:sandbox",
  "npm run maintainer:issue-kit",
  "npm run maintainer:recovery:drill",
  "npm run maintainer:durability:check",
  "npm run maintainer:validation:receipt",
  "npm run maintainer:provenance:ledger",
  "npm run maintainer:review:dossier",
  "npm run maintainer:recovery:fixtures",
  "./scripts/verify-local.sh",
  "npm run fixtures:transfer:smoke",
  "npm run compatibility:matrix:run",
  "npm run release:boundary",
  "npm run release:witness",
  "npm run release:verify:publish",
  "./scripts/merge-sprint-pr.sh",
  "post-merge `main` CI",
  "contributor validation sandbox",
  "long-lived-workspace durability questions",
  "machine-readable validation handoff",
  "public review dossier",
  "artifact path and whether that artifact is synthetic, derived, or copied-and-derived",
  "support bundle",
  "integrity audit",
  "artifacts/recovery-drill/report.json",
  "artifacts/compatibility-matrix/report.json",
  "review-dossier.json",
  "review-dossier.md",
  "artifacts/recovery-incident-fixtures/report.json"
]);

const ISSUE_TRIAGE_REQUIRED_TOKENS = Object.freeze([
  "Repo temp artifact cleanup or disk-pressure triage",
  "npm run maintainer:temp-hygiene",
  "Repo-local generated artifact cleanup or release-evidence clutter",
  "npm run maintainer:artifact-hygiene",
  "Need long-lived-workspace backup, restore, or retention guidance",
  "npm run maintainer:durability:check",
  "portable state or one machine",
  "Need one machine-readable record of what validation profile, commands, artifacts, and caveats were actually used",
  "npm run maintainer:validation:receipt -- --profile <id> --output-path <path>",
  "Need to know which repo-owned artifact family owns a public-safe path, how it is refreshed, or whether it is expected to be missing",
  "npm run maintainer:provenance:ledger",
  "Need one public-safe reviewer handoff when one change spans issue, recovery, release, compatibility, or performance evidence",
  "npm run maintainer:review:dossier -- --validation-receipt <path> --issue-kit-dir <dir> --output-dir <dir>",
  "Recovery incident fixtures",
  "npm run maintainer:recovery:fixtures",
  "review-dossier.json",
  "artifacts/recovery-incident-fixtures/report.json",
  "public-safe replay artifact"
]);

const ROTATION_SCENARIOS = Object.freeze([
  {
    id: "baseline-validation",
    title: "Baseline validation and environment routing",
    docs: [
      "docs/process/local-validation.md",
      "docs/maintainers/issue-triage.md",
      "docs/process/sprint-workflow.md"
    ],
    commands: [{ kind: "shell", value: "./scripts/verify-local.sh" }],
    artifactPaths: []
  },
  {
    id: "temp-artifact-hygiene",
    title: "Repo temp artifact cleanup and disk-pressure triage",
    docs: [
      "docs/process/temp-artifact-hygiene.md",
      "docs/process/local-validation.md",
      "docs/maintainers/issue-triage.md"
    ],
    commands: [{ kind: "package", value: "maintainer:temp-hygiene" }],
    artifactPaths: []
  },
  {
    id: "repo-artifact-hygiene",
    title: "Repo-local generated artifact cleanup",
    docs: [
      "docs/process/repo-artifact-hygiene.md",
      "docs/process/local-validation.md",
      "docs/maintainers/issue-triage.md"
    ],
    commands: [{ kind: "package", value: "maintainer:artifact-hygiene" }],
    artifactPaths: []
  },
  {
    id: "contributor-validation",
    title: "Contributor-safe validation routing",
    docs: [
      "docs/contributors/starter-kit.md",
      "docs/contributors/validation-sandbox.md",
      "docs/maintainers/handoff-pack.md"
    ],
    commands: [
      { kind: "package", value: "contributor:starter:check" },
      { kind: "package", value: "contributor:validation:sandbox" }
    ],
    artifactPaths: []
  },
  {
    id: "fixture-backed-transfer",
    title: "Fixture-backed import and transfer triage",
    docs: [
      "docs/process/transfer-fixtures.md",
      "docs/maintainers/issue-triage.md"
    ],
    commands: [{ kind: "package", value: "fixtures:transfer:smoke" }],
    artifactPaths: ["artifacts/transfer-fixtures/catalog.json"]
  },
  {
    id: "performance-and-scale",
    title: "Scale-sensitive validation routing",
    docs: [
      "docs/process/performance-gates.md",
      "docs/maintainers/issue-triage.md"
    ],
    commands: [{ kind: "package", value: "performance:gates:run" }],
    artifactPaths: ["artifacts/performance-gates/report.json"]
  },
  {
    id: "support-and-integrity",
    title: "Support artifact, issue-kit, and workspace-health interpretation",
    docs: [
      "docs/maintainers/issue-reproduction-kits.md",
      "docs/process/support-bundles.md",
      "docs/process/workspace-integrity-audits.md",
      "docs/maintainers/issue-triage.md"
    ],
    commands: [{ kind: "package", value: "maintainer:issue-kit" }],
    manualEntrypoints: [
      "Transfer panel -> Export support bundle",
      "Transfer panel -> Run integrity audit"
    ],
    artifactPaths: []
  },
  {
    id: "recovery-and-durability",
    title: "End-to-end recovery and durability routing",
    docs: [
      "docs/process/recovery-durability-drill.md",
      "docs/process/workspace-integrity-audits.md",
      "docs/process/compatibility-matrix.md",
      "docs/maintainers/ops-kit.md"
    ],
    commands: [{ kind: "package", value: "maintainer:recovery:drill" }],
    artifactPaths: ["artifacts/recovery-drill/report.json"]
  },
  {
    id: "durability-stewardship",
    title: "Long-lived workspace retention and restore-verification routing",
    docs: [
      "docs/process/durability-stewardship.md",
      "docs/process/recovery-durability-drill.md",
      "docs/process/compatibility-matrix.md",
      "docs/maintainers/issue-triage.md",
      "docs/maintainers/handoff-pack.md"
    ],
    commands: [{ kind: "package", value: "maintainer:durability:check" }],
    artifactPaths: [
      "artifacts/recovery-drill/report.json",
      "artifacts/compatibility-matrix/report.json"
    ]
  },
  {
    id: "validation-receipt-handoff",
    title: "Machine-readable validation handoff",
    docs: [
      "docs/process/validation-receipts.md",
      "docs/contributors/validation-sandbox.md",
      "docs/maintainers/ops-kit.md",
      "docs/maintainers/handoff-pack.md"
    ],
    commands: [{ kind: "package", value: "maintainer:validation:receipt" }],
    artifactPaths: []
  },
  {
    id: "fixture-provenance-ownership",
    title: "Public-safe artifact ownership and refresh map",
    docs: [
      "docs/process/fixture-provenance-ledger.md",
      "docs/maintainers/ops-kit.md",
      "docs/maintainers/handoff-pack.md",
      "docs/maintainers/issue-triage.md"
    ],
    commands: [{ kind: "package", value: "maintainer:provenance:ledger" }],
    artifactPaths: ["artifacts/fixture-provenance-ledger/report.json"]
  },
  {
    id: "review-dossier-handoff",
    title: "Cross-surface public review handoff",
    docs: [
      "docs/process/review-dossier-pack.md",
      "docs/maintainers/ops-kit.md",
      "docs/maintainers/handoff-pack.md",
      "docs/maintainers/issue-triage.md"
    ],
    commands: [{ kind: "package", value: "maintainer:review:dossier" }],
    artifactPaths: []
  },
  {
    id: "recovery-incident-replay",
    title: "Drill-derived recovery replay packaging",
    docs: [
      "docs/process/recovery-incident-fixtures.md",
      "docs/process/recovery-durability-drill.md",
      "docs/maintainers/issue-triage.md"
    ],
    commands: [{ kind: "package", value: "maintainer:recovery:fixtures" }],
    artifactPaths: ["artifacts/recovery-incident-fixtures/report.json"]
  },
  {
    id: "compatibility-and-boundary",
    title: "Compatibility and release-boundary checks",
    docs: [
      "docs/process/compatibility-matrix.md",
      "docs/process/release-boundary-regressions.md"
    ],
    commands: [
      { kind: "package", value: "compatibility:matrix:run" },
      { kind: "package", value: "release:boundary" }
    ],
    artifactPaths: ["artifacts/compatibility-matrix/report.json"]
  },
  {
    id: "release-and-rollback",
    title: "Release evidence lookup and rollback choice",
    docs: [
      "docs/process/release.md",
      "docs/process/release-witness-pack.md",
      "docs/process/release-rollback-drill.md",
      "docs/process/sprint-workflow.md"
    ],
    commands: [
      { kind: "package", value: "release:ledger" },
      { kind: "package", value: "release:witness" },
      { kind: "package", value: "release:verify:publish" },
      { kind: "package", value: "release:publish:assets" },
      { kind: "shell", value: "./scripts/merge-sprint-pr.sh" }
    ],
    artifactPaths: [
      "release-publish/release-evidence-ledger.json",
      "release-publish/release-index.json",
      "release-witness/release-witness.json"
    ]
  }
]);

const CHECKED_FILES = Object.freeze([
  "package.json",
  "scripts/maintainers/issue-reproduction-kit.js",
  "scripts/maintainers/rotation-drill.js",
  ...REQUIRED_SHELL_SCRIPTS,
  ...REQUIRED_DOC_FILES
]);

function readJson(filePath) {
  return readSafeJson(filePath);
}

function readText(filePath) {
  return readSafeText(filePath);
}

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

function commandLabel(command) {
  return command.kind === "package"
    ? `npm run ${command.value}`
    : command.value;
}

function assertTextIncludes(text, token, label) {
  if (!text.includes(token)) {
    fail(`${label} is missing required reference: ${token}`);
  }
}

function writeJson(filePath, payload) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`);
}

function createIssueKitFixtureRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "maintainer-issue-kit-"));
  const supportBundlePath = path.join(root, "fixtures", "sample.support-bundle.json");
  const outputDir = path.join(root, "issue-kit-output");

  writeJson(
    path.join(root, "release-publish", "release-evidence-ledger.json"),
    { release_tag: "v0.1.0" }
  );
  writeJson(
    path.join(root, "artifacts", "transfer-fixtures", "catalog.json"),
    { scenarios: [{ id: "round-trip" }] }
  );
  writeJson(
    path.join(root, "artifacts", "performance-gates", "report.json"),
    { status: "ok" }
  );
  writeJson(
    path.join(root, "artifacts", "compatibility-matrix", "report.json"),
    { status: "ok", supported_workspace_schema_versions: [1, 2, 3] }
  );
  writeJson(supportBundlePath, {
    format_version: 1,
    app: {
      version: "0.1.0",
      platform: "darwin",
      arch: "aarch64",
      updater: {
        enabled: false,
        current_version: "0.1.0",
        platform: "darwin-aarch64",
        disabled_reason: null
      }
    },
    workspace: {
      encrypted: true,
      lock_enabled: true,
      lock_session_locked: false,
      total_projects: 1,
      active_projects: 1,
      total_tasks: 2,
      overdue_tasks: 0
    },
    settings: {
      total_settings: 1,
      included_settings: [{ key: "locale", value: "en" }],
      redacted_keys: ["app_lock.pin_hash"]
    },
    repo_evidence: {
      transfer_fixture_catalog: {
        available: true,
        workspace_relative_path: "artifacts/transfer-fixtures/catalog.json",
        size_bytes: 28,
        sha256: "placeholder",
        facts: [{ key: "scenario_count", value: "1" }]
      }
    },
    diagnostics: [],
    redactions: ["absolute_workspace_paths", "workspace_rows"]
  });

  return {
    root,
    supportBundlePath,
    outputDir
  };
}

export function loadMaintainerRotationInputs({ repoRoot = process.cwd() } = {}) {
  return {
    repoRoot,
    packageManifest: readJson(repoPath(repoRoot, "package.json")),
    handoffPackText: readText(repoPath(repoRoot, "docs/maintainers/handoff-pack.md")),
    issueTriageText: readText(repoPath(repoRoot, "docs/maintainers/issue-triage.md")),
    opsKitText: readText(repoPath(repoRoot, "docs/maintainers/ops-kit.md")),
    rotationDrillText: readText(repoPath(repoRoot, "docs/maintainers/rotation-drill.md"))
  };
}

export function verifyMaintainerCommandSurface(inputs) {
  const missingShellScripts = REQUIRED_SHELL_SCRIPTS.filter(
    (relativePath) => !fs.existsSync(repoPath(inputs.repoRoot, relativePath))
  );
  if (missingShellScripts.length > 0) {
    fail(`Repo is missing required maintainer shell scripts: ${missingShellScripts.join(", ")}`);
  }

  const missingPackageScripts = REQUIRED_PACKAGE_SCRIPTS.filter(
    (scriptName) => !inputs.packageManifest.scripts?.[scriptName]
  );
  if (missingPackageScripts.length > 0) {
    fail(`package.json is missing required maintainer scripts: ${missingPackageScripts.join(", ")}`);
  }

  const missingDocFiles = REQUIRED_DOC_FILES.filter(
    (relativePath) => !fs.existsSync(repoPath(inputs.repoRoot, relativePath))
  );
  if (missingDocFiles.length > 0) {
    fail(`Repo is missing required maintainer docs: ${missingDocFiles.join(", ")}`);
  }

  return {
    shellScripts: REQUIRED_SHELL_SCRIPTS,
    packageScripts: REQUIRED_PACKAGE_SCRIPTS,
    docFiles: REQUIRED_DOC_FILES
  };
}

export function verifyMaintainerScenarioCatalog(inputs) {
  const scenarios = ROTATION_SCENARIOS.map((scenario) => {
    for (const relativePath of scenario.docs) {
      ensure(
        fs.existsSync(repoPath(inputs.repoRoot, relativePath)),
        `Scenario "${scenario.id}" references missing doc ${relativePath}`
      );
    }

    for (const command of scenario.commands) {
      if (command.kind === "package") {
        ensure(
          inputs.packageManifest.scripts?.[command.value],
          `Scenario "${scenario.id}" references missing package script ${command.value}`
        );
      } else if (command.kind === "shell") {
        const relativePath = command.value.replace(/^\.\//, "");
        ensure(
          fs.existsSync(repoPath(inputs.repoRoot, relativePath)),
          `Scenario "${scenario.id}" references missing shell script ${command.value}`
        );
      } else {
        fail(`Scenario "${scenario.id}" uses unsupported command kind ${command.kind}`);
      }
    }

    return {
      id: scenario.id,
      title: scenario.title,
      docs: scenario.docs,
      commands: scenario.commands.map(commandLabel),
      manualEntrypoints: scenario.manualEntrypoints ?? [],
      artifactPaths: scenario.artifactPaths.map((relativePath) => ({
        path: relativePath,
        available: fs.existsSync(repoPath(inputs.repoRoot, relativePath))
      }))
    };
  });

  return {
    scenarioIds: scenarios.map((scenario) => scenario.id),
    scenarios
  };
}

export function verifyMaintainerDocs(inputs) {
  for (const token of [
    "ops-kit.md",
    "issue-reproduction-kits.md",
    "rotation-drill.md",
    "durability-stewardship.md",
    "fixture-provenance-ledger.md",
    "review-dossier-pack.md",
    "validation-receipts.md"
  ]) {
    assertTextIncludes(
      inputs.handoffPackText,
      token,
      "docs/maintainers/handoff-pack.md"
    );
  }

  for (const token of OPS_KIT_REQUIRED_TOKENS) {
    assertTextIncludes(inputs.opsKitText, token, "docs/maintainers/ops-kit.md");
  }

  for (const token of ROTATION_DRILL_REQUIRED_TOKENS) {
    assertTextIncludes(
      inputs.rotationDrillText,
      token,
      "docs/maintainers/rotation-drill.md"
    );
  }

  for (const token of ISSUE_TRIAGE_REQUIRED_TOKENS) {
    assertTextIncludes(
      inputs.issueTriageText,
      token,
      "docs/maintainers/issue-triage.md"
    );
  }

  return {
    handoffLinks: [
      "ops-kit.md",
      "issue-reproduction-kits.md",
      "rotation-drill.md",
      "durability-stewardship.md",
      "fixture-provenance-ledger.md",
      "review-dossier-pack.md",
      "validation-receipts.md"
    ],
    opsKitTokens: OPS_KIT_REQUIRED_TOKENS,
    rotationDrillTokens: ROTATION_DRILL_REQUIRED_TOKENS,
    issueTriageTokens: ISSUE_TRIAGE_REQUIRED_TOKENS
  };
}

export function verifyIssueKitContract() {
  const fixture = createIssueKitFixtureRoot();

  try {
    buildIssueReproductionKit({
      repoRoot: fixture.root,
      supportBundlePath: fixture.supportBundlePath,
      outputDir: fixture.outputDir,
      includeCategories: "all"
    });

    const keepPath = path.join(fixture.outputDir, "keep.txt");
    fs.writeFileSync(keepPath, "keep\n");

    const rerun = buildIssueReproductionKit({
      repoRoot: fixture.root,
      supportBundlePath: fixture.supportBundlePath,
      outputDir: fixture.outputDir
    });
    const manifestPath = path.join(fixture.outputDir, ISSUE_KIT_FILE_NAME);
    const manifestText = readText(manifestPath);

    ensure(
      JSON.stringify(rerun.requested_repo_evidence_categories) ===
        JSON.stringify(DEFAULT_EVIDENCE_CATEGORIES),
      "Issue-kit default evidence categories drifted from the maintained narrow contract."
    );
    ensure(
      rerun.output_files.issue_reproduction_kit === ISSUE_KIT_FILE_NAME &&
        rerun.output_files.issue_summary === ISSUE_SUMMARY_FILE_NAME &&
        rerun.output_files.support_bundle_copy ===
          `evidence/support-bundle/${SUPPORT_BUNDLE_COPY_NAME}`,
      "Issue-kit output filenames drifted from the maintained contract."
    );
    ensure(
      rerun.skipped_repo_evidence.some(
        (record) => record.id === "release_evidence_ledger" && record.category === "release-evidence"
      ) &&
        rerun.skipped_repo_evidence.some(
          (record) => record.id === "performance_report" && record.category === "performance"
        ),
      "Issue-kit rerun no longer skips the non-default evidence categories."
    );
    ensure(
      !fs.existsSync(
        path.join(fixture.outputDir, "evidence", "release-publish", "release-evidence-ledger.json")
      ) &&
        !fs.existsSync(
          path.join(
            fixture.outputDir,
            "evidence",
            "artifacts",
            "performance-gates",
            "report.json"
          )
        ),
      "Issue-kit rerun leaked stale broader evidence into the managed output directory."
    );
    ensure(
      !fs.existsSync(keepPath),
      "Issue-kit rerun preserved an unexpected file outside the strict atomic output inventory."
    );

    const comparisonDir = path.join(fixture.root, "issue-kit-compare");
    buildIssueReproductionKit({
      repoRoot: fixture.root,
      supportBundlePath: fixture.supportBundlePath,
      outputDir: comparisonDir
    });

    ensure(
      manifestText === readText(path.join(comparisonDir, ISSUE_KIT_FILE_NAME)),
      "Issue-kit manifest is no longer deterministic for the same input state."
    );

    return {
      outputFiles: rerun.output_files,
      requestedEvidenceCategories: rerun.requested_repo_evidence_categories,
      skippedEvidenceIds: rerun.skipped_repo_evidence.map((record) => record.id).sort()
    };
  } finally {
    fs.rmSync(fixture.root, { force: true, recursive: true });
  }
}

export function runMaintainerRotationDrill({
  repoRoot = process.cwd(),
  inputs = loadMaintainerRotationInputs({ repoRoot })
} = {}) {
  const verifiers = [
    ["maintainer-command-surface", () => verifyMaintainerCommandSurface(inputs)],
    ["maintainer-scenario-catalog", () => verifyMaintainerScenarioCatalog(inputs)],
    ["maintainer-doc-links", () => verifyMaintainerDocs(inputs)],
    ["maintainer-issue-kit-contract", () => verifyIssueKitContract()]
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
  const result = runMaintainerRotationDrill();
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== "ok") {
    process.exit(1);
  }
}
