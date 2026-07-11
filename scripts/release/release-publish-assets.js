#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import {
  assertNoSymlinkComponents,
  listFilesRecursive,
  loadReleaseManifests,
  sha256File,
  validateDistinctReleaseRoots,
  validateStagedFileName,
  replaceDirectoryAtomically
} from "./release-artifacts.js";
import { buildStaticUpdaterManifest } from "./build-static-updater-json.js";
import { readBooleanOption, readOption } from "./cli-options.js";
import { collectPublishAssets } from "./collect-publish-assets.js";
import { writeReleaseEvidenceLedger } from "./release-evidence-ledger.js";
import { verifyPublishedRelease } from "./release-verification.js";

function requireExistingDirectory(directoryPath) {
  if (!directoryPath) {
    throw new Error("ASSET_DIRECTORY is required");
  }

  if (!fs.existsSync(directoryPath)) {
    throw new Error(`Asset directory does not exist: ${directoryPath}`);
  }

  if (!fs.statSync(directoryPath).isDirectory()) {
    throw new Error(`Asset directory is not a directory: ${directoryPath}`);
  }
  assertNoSymlinkComponents(directoryPath);
}

export function prepareReleasePublishDirectory({
  downloadsRoot,
  assetDirectory,
  releaseTag,
  repo,
  signUpdater = false,
  notes = "",
  skipCollect = false,
  skipUpdaterManifest = false,
  generatedAt = new Date().toISOString(),
  workflowRunUrl = "",
  workflowRunId = "",
  workflowName = "",
  transferFixtureCatalogPath = "artifacts/transfer-fixtures/catalog.json"
}) {
  if (!assetDirectory) {
    throw new Error("ASSET_DIRECTORY is required");
  }
  const roots = validateDistinctReleaseRoots(downloadsRoot, assetDirectory);
  if (skipCollect) {
    requireExistingDirectory(roots.output);
  }
  fs.mkdirSync(path.dirname(roots.output), { recursive: true });
  const temporaryDirectory = path.join(
    path.dirname(roots.output),
    `.${path.basename(roots.output)}.prepare-${crypto.randomUUID()}`
  );
  fs.mkdirSync(temporaryDirectory, { recursive: false });

  try {
    if (skipCollect) {
      for (const sourcePath of listFilesRecursive(roots.output)) {
        const relativePath = path.relative(roots.output, sourcePath);
        const targetPath = path.join(temporaryDirectory, relativePath);
        fs.mkdirSync(path.dirname(targetPath), { recursive: true });
        fs.copyFileSync(sourcePath, targetPath, fs.constants.COPYFILE_EXCL);
      }
    } else {
      collectPublishAssets({
        downloadsRoot: roots.source,
        outputDirectory: temporaryDirectory,
        releaseTag,
        generatedAt
      });
    }

    if (signUpdater && !skipUpdaterManifest) {
      buildStaticUpdaterManifest({
        downloadsRoot: roots.source,
        outputPath: path.join(temporaryDirectory, "latest.json"),
        releaseTag,
        repo,
        notes,
        assetDirectory: temporaryDirectory,
        generatedAt
      });
    }

    const verification = verifyPublishedRelease({
      downloadsRoot: roots.source,
      assetDirectory: temporaryDirectory,
      releaseTag,
      repo,
      signUpdater,
      notes
    });
    writeReleaseEvidenceLedger({
      downloadsRoot: roots.source,
      assetDirectory: temporaryDirectory,
      logicalAssetDirectory: roots.output,
      releaseTag,
      repo,
      signUpdater,
      notes,
      generatedAt,
      workflowRunUrl,
      workflowRunId,
      workflowName,
      transferFixtureCatalogPath
    });
    validateReleaseUploadSet({
      releaseTag,
      assetDirectory: temporaryDirectory,
      downloadsRoot: roots.source,
      repo,
      signUpdater,
      notes
    });
    replaceDirectoryAtomically(temporaryDirectory, roots.output);

    return {
      ...verification,
      assetDirectory: roots.output,
      releaseTag,
      releaseEvidenceLedgerPath: path.join(
        roots.output,
        "release-evidence-ledger.json"
      )
    };
  } catch (error) {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
    throw error;
  }
}

export function ensureDraftReleaseExists({
  releaseTag,
  execFile = execFileSync,
  cwd = process.cwd(),
  env = process.env
}) {
  let output;
  try {
    output = execFile("gh", ["release", "view", releaseTag, "--json", "isDraft"], {
      cwd,
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    });
  } catch (error) {
    const details = [error?.message, error?.stderr?.toString?.(), error?.stdout?.toString?.()]
      .filter(Boolean)
      .join("\n");
    const fatalInspectionError =
      /(auth|credential|permission|forbidden|rate.?limit|network|timed?\s*out|timeout|ECONN|ENOTFOUND|could not resolve|TLS|certificate)/i.test(
        details
      );
    const releaseMissing =
      /release not found|no release found/i.test(details) ||
      /HTTP 404: Not Found.*\/releases\/tags\//i.test(details);
    if (fatalInspectionError || !releaseMissing) {
      throw new Error(`Unable to inspect draft release ${releaseTag}: ${details || "unknown gh error"}`);
    }
    execFile(
      "gh",
      [
        "release",
        "create",
        releaseTag,
        "--draft",
        "--title",
        releaseTag,
        "--notes",
        `Automated draft release for ${releaseTag}.`
      ],
      {
        cwd,
        env,
        stdio: "inherit"
      }
    );

    return { created: true, isDraft: true };
  }

  let release;
  try {
    release = JSON.parse(String(output || ""));
  } catch (error) {
    throw new Error(
      `Unable to inspect draft release ${releaseTag}: malformed gh JSON: ${error instanceof Error ? error.message : String(error)}`
    );
  }
  if (release.isDraft !== true) {
    throw new Error(`Release ${releaseTag} already exists and is not a draft`);
  }
  return { created: false, isDraft: true };
}

export function validateReleaseUploadSet({
  releaseTag,
  assetDirectory,
  downloadsRoot,
  repo,
  signUpdater = false,
  notes = ""
}) {
  requireExistingDirectory(assetDirectory);
  verifyPublishedRelease({
    downloadsRoot,
    assetDirectory,
    releaseTag,
    repo,
    signUpdater,
    notes
  });
  const manifests = loadReleaseManifests(downloadsRoot);
  const expectedNames = new Set();
  for (const manifest of manifests) {
    for (const artifact of manifest.artifacts) {
      const fileName = validateStagedFileName(artifact.staged_file_name);
      if (expectedNames.has(fileName)) {
        throw new Error(`Duplicate release upload file name: ${fileName}`);
      }
      expectedNames.add(fileName);
    }
  }
  for (const metadataName of [
    "release-index.json",
    "release-evidence-ledger.json",
    ...(signUpdater ? ["latest.json"] : [])
  ]) {
    if (expectedNames.has(metadataName)) {
      throw new Error(`Duplicate release metadata file name: ${metadataName}`);
    }
    expectedNames.add(metadataName);
  }

  const files = listFilesRecursive(assetDirectory);
  const actualByName = new Map();
  for (const filePath of files) {
    const relative = path.relative(assetDirectory, filePath);
    const fileName = validateStagedFileName(relative, "release upload path");
    if (actualByName.has(fileName)) {
      throw new Error(`Duplicate release upload path: ${fileName}`);
    }
    actualByName.set(fileName, filePath);
  }
  const missing = [...expectedNames].filter((fileName) => !actualByName.has(fileName));
  const extras = [...actualByName.keys()].filter((fileName) => !expectedNames.has(fileName));
  if (missing.length > 0 || extras.length > 0) {
    throw new Error(
      `Release upload allowlist mismatch; missing: ${missing.join(", ") || "none"}; extras: ${extras.join(", ") || "none"}`
    );
  }
  const ledger = JSON.parse(
    fs.readFileSync(actualByName.get("release-evidence-ledger.json"), "utf8")
  );
  if (ledger.release_tag !== releaseTag) {
    throw new Error(`Release evidence ledger tag does not match ${releaseTag}`);
  }
  return [...expectedNames]
    .sort()
    .map((fileName) => ({
      fileName,
      filePath: actualByName.get(fileName),
      sha256: sha256File(actualByName.get(fileName))
    }));
}

export function uploadReleaseAssets({
  releaseTag,
  assetDirectory,
  execFile = execFileSync,
  cwd = process.cwd(),
  env = process.env,
  downloadsRoot,
  repo,
  signUpdater = false,
  notes = ""
}) {
  const uploadPlan = validateReleaseUploadSet({
    releaseTag,
    assetDirectory,
    downloadsRoot,
    repo,
    signUpdater,
    notes
  });
  const files = uploadPlan.map((entry) => entry.filePath);

  execFile("gh", ["release", "upload", releaseTag, ...files], {
    cwd,
    env,
    stdio: "inherit"
  });

  return files;
}

export function publishReleaseAssets({
  publish = false,
  execFile = execFileSync,
  cwd = process.cwd(),
  env = process.env,
  ...options
} = {}) {
  const prepared = prepareReleasePublishDirectory(options);
  if (!publish) {
    return {
      ...prepared,
      published: false,
      releaseCreated: false,
      uploadedFiles: []
    };
  }

  validateReleaseUploadSet({
    releaseTag: prepared.releaseTag,
    assetDirectory: prepared.assetDirectory,
    downloadsRoot: options.downloadsRoot,
    repo: options.repo,
    signUpdater: options.signUpdater,
    notes: options.notes
  });
  const draftRelease = ensureDraftReleaseExists({
    releaseTag: prepared.releaseTag,
    execFile,
    cwd,
    env
  });
  const uploadedFiles = uploadReleaseAssets({
    releaseTag: prepared.releaseTag,
    assetDirectory: prepared.assetDirectory,
    execFile,
    cwd,
    env,
    downloadsRoot: options.downloadsRoot,
    repo: options.repo,
    signUpdater: options.signUpdater,
    notes: options.notes
  });

  return {
    ...prepared,
    published: true,
    releaseCreated: draftRelease.created,
    uploadedFiles
  };
}

function formatUpdaterSummary(result) {
  return result.updaterEnabled
    ? `updater targets: ${result.updaterTargets.join(", ")}`
    : "updater disabled";
}

function runPublishReleaseAssetsCli({ argv = process.argv, env = process.env } = {}) {
  const downloadsRoot = readOption("downloads-root", env.DOWNLOADS_ROOT, argv);
  const assetDirectory = readOption("asset-directory", env.ASSET_DIRECTORY, argv);
  const releaseTag = readOption("release-tag", env.RELEASE_TAG, argv);
  const repo = readOption("repo", env.GITHUB_REPOSITORY, argv);
  const notes = readOption("notes", env.RELEASE_NOTES || "", argv);
  const signUpdater = readBooleanOption("sign-updater", env.SIGN_UPDATER ?? false, argv);
  const publish = readBooleanOption("publish", env.PUBLISH_RELEASE ?? false, argv);
  const skipCollect = readBooleanOption("skip-collect", env.SKIP_COLLECT ?? false, argv);
  const skipUpdaterManifest = readBooleanOption(
    "skip-updater-manifest",
    env.SKIP_UPDATER_MANIFEST ?? false,
    argv
  );
  const workflowRunUrl = readOption("workflow-run-url", env.WORKFLOW_RUN_URL || "", argv);
  const workflowRunId = readOption("workflow-run-id", env.GITHUB_RUN_ID || "", argv);
  const workflowName = readOption("workflow-name", env.GITHUB_WORKFLOW || "", argv);
  const transferFixtureCatalogPath = readOption(
    "transfer-fixture-catalog",
    env.TRANSFER_FIXTURE_CATALOG || "artifacts/transfer-fixtures/catalog.json",
    argv
  );

  const result = publishReleaseAssets({
    downloadsRoot,
    assetDirectory,
    releaseTag,
    repo,
    notes,
    signUpdater,
    publish,
    skipCollect,
    skipUpdaterManifest,
    workflowRunUrl,
    workflowRunId,
    workflowName,
    transferFixtureCatalogPath
  });

  const action = publish ? "Published" : "Prepared";
  console.log(
    `${action} release assets for ${releaseTag}: ${result.variantCount} variants, ${result.artifactCount} artifacts, ${formatUpdaterSummary(result)}.`
  );
  console.log(`Release evidence ledger: ${result.releaseEvidenceLedgerPath}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    runPublishReleaseAssetsCli();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
