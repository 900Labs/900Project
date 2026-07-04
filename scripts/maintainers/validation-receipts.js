#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

import {
  VALIDATION_RECEIPT_CAVEATS,
  VALIDATION_RECEIPT_PROFILES,
  getValidationReceiptProfile,
  listValidationReceiptProfiles
} from "../validation-profiles.js";

export const VALIDATION_RECEIPT_FORMAT_VERSION = 1;
export const VALIDATION_RECEIPT_GUIDE_PATH = "docs/process/validation-receipts.md";

const REQUIRED_PATHS = Object.freeze([
  "package.json",
  VALIDATION_RECEIPT_GUIDE_PATH,
  "docs/contributors/validation-sandbox.md",
  "docs/process/local-validation.md",
  "docs/process/temp-artifact-hygiene.md",
  "docs/process/repo-artifact-hygiene.md",
  "docs/maintainers/handoff-pack.md",
  "docs/maintainers/ops-kit.md",
  "docs/maintainers/issue-triage.md",
  "scripts/validation-profiles.js"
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

function parseArgs(argv) {
  const options = {
    profileId: null,
    outputPath: null,
    caveatIds: [],
    listProfiles: false
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    switch (token) {
      case "--profile":
        options.profileId = argv[index + 1] ?? null;
        index += 1;
        break;
      case "--output-path":
        options.outputPath = argv[index + 1] ?? null;
        index += 1;
        break;
      case "--caveat":
        options.caveatIds.push(argv[index + 1] ?? "");
        index += 1;
        break;
      case "--list-profiles":
        options.listProfiles = true;
        break;
      default:
        fail(`Unsupported argument: ${token}`);
    }
  }

  if (!options.listProfiles) {
    ensure(typeof options.profileId === "string" && options.profileId.length > 0, "--profile is required");
  }

  if (options.outputPath !== null) {
    ensure(options.outputPath.length > 0, "--output-path must not be empty");
  }

  return options;
}

function resolveOutputPath(repoRoot, outputPath) {
  if (outputPath === null) {
    return null;
  }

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

function writeJson(filePath, payload) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(payload, null, 2)}\n`);
}

export function loadValidationReceiptInputs({ repoRoot = process.cwd() } = {}) {
  const pathExistsByPath = Object.create(null);

  for (const relativePath of REQUIRED_PATHS) {
    pathExistsByPath[relativePath] = fs.existsSync(repoPath(repoRoot, relativePath));
  }

  return {
    repoRoot,
    packageManifest: pathExistsByPath["package.json"]
      ? readJson(repoPath(repoRoot, "package.json"))
      : null,
    pathExistsByPath
  };
}

export function verifyValidationReceiptContract(inputs) {
  const missingPaths = REQUIRED_PATHS.filter(
    (relativePath) => inputs.pathExistsByPath[relativePath] !== true
  );
  ensure(
    missingPaths.length === 0,
    `Repo is missing required validation-receipt inputs: ${missingPaths.join(", ")}`
  );

  const actualCommand = inputs.packageManifest?.scripts?.["maintainer:validation:receipt"];
  ensure(
    typeof actualCommand === "string",
    "package.json is missing required script maintainer:validation:receipt"
  );
  ensure(
    actualCommand === "node scripts/maintainers/validation-receipts.js",
    `package.json script maintainer:validation:receipt drifted from the maintained contract. Expected "node scripts/maintainers/validation-receipts.js" but found "${actualCommand}".`
  );

  return {
    packageScript: {
      name: "maintainer:validation:receipt",
      command: actualCommand
    },
    requiredPaths: REQUIRED_PATHS
  };
}

function buildReceiptProfile(profile, caveatIds) {
  return {
    id: profile.id,
    owner: profile.owner,
    title: profile.title,
    scope: profile.scope,
    commands: [...profile.commands],
    evidence_paths: [...profile.evidencePaths],
    owner_docs: [...profile.ownerDocs],
    stop_and_ask: [...profile.stopAndAsk],
    environment_caveat_ids: [...profile.environmentCaveatIds],
    environment_caveats: caveatIds.map((id) => ({
      id,
      description: VALIDATION_RECEIPT_CAVEATS[id]
    }))
  };
}

export function createValidationReceipt({
  repoRoot = process.cwd(),
  profileId,
  caveatIds = [],
  inputs
} = {}) {
  const loadedInputs = inputs ?? loadValidationReceiptInputs({ repoRoot });
  const contract = verifyValidationReceiptContract(loadedInputs);
  const profile = getValidationReceiptProfile(profileId);

  ensure(
    profile !== null,
    `Unknown validation profile "${profileId}". Use one of: ${VALIDATION_RECEIPT_PROFILES.map((entry) => entry.id).join(", ")}`
  );

  const unknownCaveatIds = caveatIds.filter((id) => !(id in VALIDATION_RECEIPT_CAVEATS));
  ensure(
    unknownCaveatIds.length === 0,
    `Unknown validation caveat id(s): ${unknownCaveatIds.join(", ")}`
  );

  const unsupportedCaveatIds = caveatIds.filter(
    (id) => !profile.environmentCaveatIds.includes(id)
  );
  ensure(
    unsupportedCaveatIds.length === 0,
    `Profile ${profile.id} does not allow caveat id(s): ${unsupportedCaveatIds.join(", ")}`
  );

  const uniqueCaveatIds = [...new Set(caveatIds)];

  return {
    format_version: VALIDATION_RECEIPT_FORMAT_VERSION,
    receipt_type: "validation-receipt",
    generated_at: new Date().toISOString(),
    repo: {
      branch: gitValue(repoRoot, ["rev-parse", "--abbrev-ref", "HEAD"]),
      commit: gitValue(repoRoot, ["rev-parse", "HEAD"])
    },
    boundaries: {
      execution_model:
        "This receipt records a reviewed validation profile and selected caveats. It does not execute the listed commands.",
      artifact_scope:
        "Proof must come from the listed repo-owned command output or artifact paths, not from private workspace content.",
      privacy_rule:
        "Do not attach live workspace databases, attachment blobs, or maintainer-local secret material."
    },
    profile: buildReceiptProfile(profile, uniqueCaveatIds),
    contract: contract.packageScript
  };
}

export function runValidationReceiptCommand({
  repoRoot = process.cwd(),
  argv = process.argv.slice(2),
  inputs
} = {}) {
  const options = parseArgs(argv);

  if (options.listProfiles) {
    return {
      status: "ok",
      profiles: listValidationReceiptProfiles(),
      caveats: VALIDATION_RECEIPT_CAVEATS
    };
  }

  const receipt = createValidationReceipt({
    repoRoot,
    profileId: options.profileId,
    caveatIds: options.caveatIds,
    inputs
  });

  const resolvedOutputPath = resolveOutputPath(repoRoot, options.outputPath);
  if (resolvedOutputPath !== null) {
    writeJson(resolvedOutputPath, receipt);
  }

  return {
    status: "ok",
    outputPath: resolvedOutputPath,
    checkedFiles: REQUIRED_PATHS,
    receipt
  };
}

function unexpectedFailureResult(error) {
  return {
    status: "failed",
    message: error instanceof Error ? error.message : String(error),
    profiles: listValidationReceiptProfiles(),
    caveats: VALIDATION_RECEIPT_CAVEATS
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = (() => {
    try {
      return runValidationReceiptCommand();
    } catch (error) {
      return unexpectedFailureResult(error);
    }
  })();

  console.log(JSON.stringify(result, null, 2));
  if (result.status !== "ok") {
    process.exit(1);
  }
}
