#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

import {
  FIXTURE_PROVENANCE_FAMILIES,
  listFixtureProvenanceFamilies
} from "../fixture-provenance-families.js";

export const FIXTURE_PROVENANCE_LEDGER_FORMAT_VERSION = 1;
export const FIXTURE_PROVENANCE_LEDGER_GUIDE_PATH =
  "docs/process/fixture-provenance-ledger.md";
export const DEFAULT_FIXTURE_PROVENANCE_LEDGER_OUTPUT_PATH =
  "artifacts/fixture-provenance-ledger/report.json";

const REQUIRED_PATHS = Object.freeze([
  "package.json",
  FIXTURE_PROVENANCE_LEDGER_GUIDE_PATH,
  "docs/maintainers/ops-kit.md",
  "docs/maintainers/handoff-pack.md",
  "docs/maintainers/issue-triage.md",
  "docs/maintainers/rotation-drill.md",
  "docs/process/local-validation.md",
  "docs/process/transfer-fixtures.md",
  "docs/process/performance-gates.md",
  "docs/process/compatibility-matrix.md",
  "docs/process/recovery-durability-drill.md",
  "docs/process/recovery-incident-fixtures.md",
  "docs/process/release.md",
  "docs/process/release-witness-pack.md",
  "docs/process/validation-receipts.md",
  "scripts/fixture-provenance-families.js"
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

function toPortablePath(value) {
  return value.split(path.sep).join("/");
}

function parseArgs(argv) {
  const options = {
    outputPath: DEFAULT_FIXTURE_PROVENANCE_LEDGER_OUTPUT_PATH,
    listFamilies: false
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    switch (token) {
      case "--output-path":
        options.outputPath = argv[index + 1] ?? "";
        index += 1;
        break;
      case "--list-families":
        options.listFamilies = true;
        break;
      default:
        fail(`Unsupported argument: ${token}`);
    }
  }

  ensure(options.outputPath.length > 0, "--output-path must not be empty");
  return options;
}

function resolveOutputPath(repoRoot, outputPath) {
  return path.isAbsolute(outputPath) ? outputPath : repoPath(repoRoot, outputPath);
}

function gitValue(repoRoot, args, fallback = null) {
  try {
    return execFileSync("git", args, {
      cwd: repoRoot,
      encoding: "utf8"
    }).trim();
  } catch {
    return fallback;
  }
}

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function summarizeDirectory(absolutePath) {
  let fileCount = 0;
  let directoryCount = 0;
  let totalSizeBytes = 0;
  const stack = [absolutePath];

  while (stack.length > 0) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const entryPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        directoryCount += 1;
        stack.push(entryPath);
        continue;
      }

      if (entry.isFile()) {
        fileCount += 1;
        totalSizeBytes += fs.statSync(entryPath).size;
      }
    }
  }

  return {
    file_count: fileCount,
    directory_count: directoryCount,
    total_size_bytes: totalSizeBytes
  };
}

function summarizeManagedPath(repoRoot, relativePath) {
  const absolutePath = repoPath(repoRoot, relativePath);
  const workspaceRelativePath = toPortablePath(relativePath);

  if (!fs.existsSync(absolutePath)) {
    return {
      workspace_relative_path: workspaceRelativePath,
      available: false
    };
  }

  const stats = fs.statSync(absolutePath);
  if (stats.isDirectory()) {
    return {
      workspace_relative_path: workspaceRelativePath,
      available: true,
      kind: "directory",
      ...summarizeDirectory(absolutePath)
    };
  }

  ensure(stats.isFile(), `Managed path must be a file or directory: ${relativePath}`);
  return {
    workspace_relative_path: workspaceRelativePath,
    available: true,
    kind: "file",
    size_bytes: stats.size,
    sha256: sha256File(absolutePath)
  };
}

function writeJson(filePath, payload) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`);
}

export function loadFixtureProvenanceInputs({ repoRoot = process.cwd() } = {}) {
  const pathExistsByPath = Object.create(null);
  for (const relativePath of REQUIRED_PATHS) {
    pathExistsByPath[relativePath] = fs.existsSync(repoPath(repoRoot, relativePath));
  }

  const packageManifest = pathExistsByPath["package.json"]
    ? JSON.parse(fs.readFileSync(repoPath(repoRoot, "package.json"), "utf8"))
    : null;

  return {
    repoRoot,
    packageManifest,
    pathExistsByPath
  };
}

export function verifyFixtureProvenanceContract(inputs) {
  const missingPaths = REQUIRED_PATHS.filter(
    (relativePath) => inputs.pathExistsByPath[relativePath] !== true
  );
  ensure(
    missingPaths.length === 0,
    `Repo is missing required fixture-provenance inputs: ${missingPaths.join(", ")}`
  );

  const actualCommand = inputs.packageManifest?.scripts?.["maintainer:provenance:ledger"];
  ensure(
    typeof actualCommand === "string",
    "package.json is missing required script maintainer:provenance:ledger"
  );
  ensure(
    actualCommand === "node scripts/maintainers/fixture-provenance-ledger.js",
    `package.json script maintainer:provenance:ledger drifted from the maintained contract. Expected "node scripts/maintainers/fixture-provenance-ledger.js" but found "${actualCommand}".`
  );

  return {
    packageScript: {
      name: "maintainer:provenance:ledger",
      command: actualCommand
    },
    requiredPaths: REQUIRED_PATHS
  };
}

function buildFamilyEntry(repoRoot, family) {
  return {
    id: family.id,
    title: family.title,
    summary: family.summary,
    provenance_classification: family.provenanceClassification,
    sprint_introduced: family.sprintIntroduced,
    owner_commands: [...family.ownerCommands],
    canonical_docs: [...family.canonicalDocs],
    refresh: {
      cadence: family.refreshCadence,
      triggers: [...family.refreshTriggers]
    },
    retention: {
      safe_rule: family.safeRetention
    },
    stop_and_ask: [...family.stopAndAsk],
    artifacts: family.artifactPaths.map((relativePath) =>
      summarizeManagedPath(repoRoot, relativePath)
    )
  };
}

export function buildFixtureProvenanceLedger({
  repoRoot = process.cwd(),
  generatedAt = new Date().toISOString(),
  inputs
} = {}) {
  const loadedInputs = inputs ?? loadFixtureProvenanceInputs({ repoRoot });
  const contract = verifyFixtureProvenanceContract(loadedInputs);

  return {
    format_version: FIXTURE_PROVENANCE_LEDGER_FORMAT_VERSION,
    ledger_type: "fixture-provenance-ledger",
    generated_at: generatedAt,
    repo: {
      branch: gitValue(repoRoot, ["rev-parse", "--abbrev-ref", "HEAD"]),
      commit: gitValue(repoRoot, ["rev-parse", "HEAD"])
    },
    boundaries: {
      scope:
        "This ledger documents the repo-owned public fixture and generated evidence surface. It does not package private workspace content.",
      provenance_rule:
        "Each family must keep one explicit owner command, provenance classification, refresh rule, and safe-retention note.",
      privacy_rule:
        "Missing or stale public-safe artifacts should be reported explicitly instead of backfilling them from private machine state."
    },
    contract: contract.packageScript,
    families: FIXTURE_PROVENANCE_FAMILIES.map((family) =>
      buildFamilyEntry(repoRoot, family)
    )
  };
}

export function runFixtureProvenanceLedgerCommand({
  repoRoot = process.cwd(),
  argv = process.argv.slice(2),
  inputs
} = {}) {
  const options = parseArgs(argv);

  if (options.listFamilies) {
    return {
      status: "ok",
      families: listFixtureProvenanceFamilies()
    };
  }

  const ledger = buildFixtureProvenanceLedger({ repoRoot, inputs });
  const resolvedOutputPath = resolveOutputPath(repoRoot, options.outputPath);
  writeJson(resolvedOutputPath, ledger);

  return {
    status: "ok",
    outputPath: resolvedOutputPath,
    checkedFiles: REQUIRED_PATHS,
    ledger
  };
}

const isMainModule =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMainModule) {
  try {
    const result = runFixtureProvenanceLedgerCommand();
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  } catch (error) {
    process.stderr.write(
      `${JSON.stringify(
        {
          status: "error",
          message: error instanceof Error ? error.message : String(error)
        },
        null,
        2
      )}\n`
    );
    process.exitCode = 1;
  }
}
