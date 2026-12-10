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
import { isReleaseVersionTag, requireReleaseVersions } from "./verify-release-version.js";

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
    const reuseVerification = skipCollect && (!signUpdater || skipUpdaterManifest);
    const releaseIndexDate = reuseVerification
      ? JSON.parse(fs.readFileSync(path.join(temporaryDirectory, "release-index.json"), "utf8")).generated_at
      : undefined;
    writeReleaseEvidenceLedger({
      downloadsRoot: roots.source,
      assetDirectory: temporaryDirectory,
      logicalAssetDirectory: roots.output,
      releaseTag,
      repo,
      signUpdater,
      notes,
      generatedAt: releaseIndexDate ?? generatedAt,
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
  repo,
  targetSha,
  execFile = execFileSync,
  cwd = process.cwd(),
  env = process.env
}) {
  if (!isReleaseVersionTag(releaseTag)) {
    throw new Error("A version tag such as v0.1.1 is required to upload a draft release");
  }
  if (!/^[\w-]+\/[\w.-]+$/.test(repo ?? "") || repo.endsWith("/.") || repo.endsWith("/..")) {
    throw new Error("A GitHub owner/repo is required to upload a draft release");
  }
  if (!/^[0-9a-f]{40}$/.test(targetSha ?? "")) {
    throw new Error("A full release target commit SHA is required to upload a draft release");
  }

  const repoEndpoint = `repos/${repo}`;
  const api = (...args) => callGitHubApi(args, { execFile, cwd, env });
  const pages = api(`${repoEndpoint}/releases?per_page=100`, "--paginate", "--slurp");
  if (!Array.isArray(pages) || pages.some((page) => !Array.isArray(page))) {
    throw new Error("GitHub returned an invalid release list");
  }
  const matches = pages.flat().filter((release) => release.tag_name === releaseTag);
  if (matches.some((release) => release.draft !== true)) {
    throw new Error(`Release ${releaseTag} is already public`);
  }
  if (matches.length > 1) {
    throw new Error(`Multiple drafts use release tag ${releaseTag}`);
  }

  const tagEndpoint = `${repoEndpoint}/git/ref/tags/${encodeURIComponent(releaseTag)}`;
  const tagRef = callGitHubApi([tagEndpoint], { execFile, cwd, env, allowMissing: true });
  if (tagRef !== undefined) {
    let target = tagRef?.object;
    const visited = new Set();
    while (target?.type === "tag" && /^[0-9a-f]{40}$/.test(target.sha) && !visited.has(target.sha)) {
      visited.add(target.sha);
      target = api(`${repoEndpoint}/git/tags/${target.sha}`).object;
    }
    if (tagRef?.ref !== `refs/tags/${releaseTag}` || target?.type !== "commit" || target.sha !== targetSha) {
      throw new Error(`Existing tag ${releaseTag} does not resolve to ${targetSha}`);
    }
  }

  const existing = matches[0];
  const release = existing ?? api(
    `${repoEndpoint}/releases`,
    "--method",
    "POST",
    "-F",
    "draft=true",
    "-f",
    `tag_name=${releaseTag}`,
    "-f",
    `target_commitish=${targetSha}`,
    "-f",
    `name=${releaseTag}`,
    "-f",
    `body=Automated draft release for ${releaseTag}.`
  );
  if (release.draft !== true || release.tag_name !== releaseTag || release.target_commitish !== targetSha) {
    throw new Error(`Draft release ${releaseTag} does not target ${targetSha}`);
  }
  if (!Number.isSafeInteger(release.id) || release.id <= 0 || !Array.isArray(release.assets)) {
    throw new Error(`GitHub returned an invalid draft release for ${releaseTag}`);
  }
  return { created: !existing, id: release.id, assets: release.assets };
}

function callGitHubApi(args, { execFile, cwd, env, allowMissing = false }) {
  let output;
  try {
    output = execFile("gh", ["api", ...args, "--hostname", "github.com"], {
      cwd,
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    });
  } catch (error) {
    const details = error.stderr?.toString() || error.message;
    if (allowMissing && /^gh: Not Found \(HTTP 404\)\s*$/i.test(details)) {
      return undefined;
    }
    throw new Error(`GitHub request for ${args[0]} failed: ${details.trim()}`);
  }
  try {
    return JSON.parse(output);
  } catch {
    throw new Error(`GitHub returned malformed JSON for ${args[0]}`);
  }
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

function uploadReleaseAssets({
  releaseTag,
  repo,
  targetSha,
  uploadPlan,
  draftRelease,
  execFile,
  cwd,
  env
}) {
  const expected = new Map(uploadPlan.map((entry) => [entry.fileName, entry]));
  for (const asset of draftRelease.assets) {
    const entry = expected.get(asset.name);
    if (!entry || asset.state !== "uploaded" || asset.digest !== `sha256:${entry.sha256}`) {
      throw new Error(`Draft release ${releaseTag} contains an unexpected asset or digest: ${asset.name}`);
    }
    expected.delete(asset.name);
  }

  const uploaded = [];
  for (const entry of expected.values()) {
    const release = callGitHubApi([`repos/${repo}/releases/${draftRelease.id}`], { execFile, cwd, env });
    if (release.id !== draftRelease.id || release.draft !== true ||
        release.tag_name !== releaseTag || release.target_commitish !== targetSha) {
      throw new Error(`Draft release ${releaseTag} changed before uploading ${entry.fileName}`);
    }
    const uploadEndpoint = `https://uploads.github.com/repos/${repo}/releases/${draftRelease.id}/assets?name=${encodeURIComponent(entry.fileName)}`;
    const asset = callGitHubApi([
      uploadEndpoint,
      "--method",
      "POST",
      "--header",
      "Content-Type: application/octet-stream",
      "--input",
      entry.filePath
    ], { execFile, cwd, env });
    if (asset.name !== entry.fileName || asset.state !== "uploaded" || asset.digest !== `sha256:${entry.sha256}`) {
      throw new Error(`GitHub reported a different upload name, state, or digest for ${entry.fileName}`);
    }
    uploaded.push(entry.filePath);
  }

  return uploaded;
}

export function publishReleaseAssets({
  publish = false,
  execFile = execFileSync,
  cwd = process.cwd(),
  env = process.env,
  targetSha = env.GITHUB_SHA,
  ...options
} = {}) {
  if (publish) {
    requireReleaseVersions({ repoRoot: cwd, releaseTag: options.releaseTag });
    if (env.GITHUB_SHA && targetSha !== env.GITHUB_SHA) {
      throw new Error(`Release target commit must equal the workflow SHA ${env.GITHUB_SHA}`);
    }
    const checkoutSha = execFile("git", ["rev-parse", "HEAD"], { cwd, env, encoding: "utf8" }).trim();
    if (checkoutSha !== targetSha) {
      throw new Error(`Release target commit must equal the checkout SHA ${checkoutSha}`);
    }
  }
  const prepared = prepareReleasePublishDirectory(options);
  if (!publish) {
    return {
      ...prepared,
      published: false,
      releaseCreated: false,
      uploadedFiles: []
    };
  }

  const uploadPlan = validateReleaseUploadSet({
    releaseTag: prepared.releaseTag,
    assetDirectory: prepared.assetDirectory,
    downloadsRoot: options.downloadsRoot,
    repo: options.repo,
    signUpdater: options.signUpdater,
    notes: options.notes
  });
  const draftRelease = ensureDraftReleaseExists({
    releaseTag: prepared.releaseTag,
    repo: options.repo,
    targetSha,
    execFile,
    cwd,
    env
  });
  const uploadedFiles = uploadReleaseAssets({
    releaseTag: prepared.releaseTag,
    repo: options.repo,
    targetSha,
    uploadPlan,
    draftRelease,
    execFile,
    cwd,
    env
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
  const targetSha = readOption("target-sha", env.RELEASE_TARGET_SHA || env.GITHUB_SHA, argv);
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
    targetSha,
    env,
    skipCollect,
    skipUpdaterManifest,
    workflowRunUrl,
    workflowRunId,
    workflowName,
    transferFixtureCatalogPath
  });

  const action = publish ? "Verified draft uploads" : "Prepared release assets";
  console.log(
    `${action} for ${releaseTag}: ${result.variantCount} variants, ${result.artifactCount} artifacts, ${formatUpdaterSummary(result)}.`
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
