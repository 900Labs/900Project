#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { listFilesRecursive } from "./release-artifacts.js";
import { buildStaticUpdaterManifest } from "./build-static-updater-json.js";
import { readBooleanOption, readOption } from "./cli-options.js";
import { collectPublishAssets } from "./collect-publish-assets.js";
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
  generatedAt = new Date().toISOString()
}) {
  if (!assetDirectory) {
    throw new Error("ASSET_DIRECTORY is required");
  }

  if (skipCollect) {
    requireExistingDirectory(assetDirectory);
  } else {
    collectPublishAssets({
      downloadsRoot,
      outputDirectory: assetDirectory,
      releaseTag,
      generatedAt
    });
  }

  if (signUpdater && !skipUpdaterManifest) {
    buildStaticUpdaterManifest({
      downloadsRoot,
      outputPath: path.join(assetDirectory, "latest.json"),
      releaseTag,
      repo,
      notes,
      assetDirectory,
      generatedAt
    });
  }

  const verification = verifyPublishedRelease({
    downloadsRoot,
    assetDirectory,
    releaseTag,
    repo,
    signUpdater,
    notes
  });

  return {
    ...verification,
    assetDirectory,
    releaseTag
  };
}

export function ensureDraftReleaseExists({
  releaseTag,
  execFile = execFileSync,
  cwd = process.cwd(),
  env = process.env
}) {
  try {
    execFile("gh", ["release", "view", releaseTag], {
      cwd,
      env,
      stdio: "ignore"
    });
    return { created: false };
  } catch {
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

    return { created: true };
  }
}

export function uploadReleaseAssets({
  releaseTag,
  assetDirectory,
  execFile = execFileSync,
  cwd = process.cwd(),
  env = process.env
}) {
  requireExistingDirectory(assetDirectory);

  const files = listFilesRecursive(assetDirectory);
  if (files.length === 0) {
    throw new Error(`No files were available to upload from ${assetDirectory}`);
  }

  execFile("gh", ["release", "upload", releaseTag, ...files, "--clobber"], {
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
  const skipCollect = readBooleanOption("skip-collect", env.SKIP_COLLECT ?? false, argv);
  const skipUpdaterManifest = readBooleanOption(
    "skip-updater-manifest",
    env.SKIP_UPDATER_MANIFEST ?? false,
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
    skipUpdaterManifest
  });

  const action = publish ? "Published" : "Prepared";
  console.log(
    `${action} release assets for ${releaseTag}: ${result.variantCount} variants, ${result.artifactCount} artifacts, ${formatUpdaterSummary(result)}.`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    runPublishReleaseAssetsCli();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
