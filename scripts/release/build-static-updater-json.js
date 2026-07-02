#!/usr/bin/env node

import fs from "node:fs";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { createUpdaterReleaseManifest, loadReleaseManifests } from "./release-artifacts.js";
import { readOption } from "./cli-options.js";

export function buildStaticUpdaterManifest({
  downloadsRoot,
  outputPath,
  releaseTag,
  repo,
  notes = "",
  assetDirectory,
  generatedAt = new Date().toISOString()
}) {
  if (!downloadsRoot) {
    throw new Error("DOWNLOADS_ROOT is required");
  }

  if (!outputPath) {
    throw new Error("OUTPUT_PATH is required");
  }

  if (!releaseTag) {
    throw new Error("RELEASE_TAG is required");
  }

  if (!repo) {
    throw new Error("GITHUB_REPOSITORY is required");
  }

  if (!assetDirectory) {
    throw new Error("ASSET_DIRECTORY is required");
  }

  const manifests = loadReleaseManifests(downloadsRoot);
  const payload = createUpdaterReleaseManifest(manifests, {
    releaseTag,
    repo,
    notes,
    assetDirectory
  });
  payload.pub_date = generatedAt;

  fs.writeFileSync(outputPath, `${JSON.stringify(payload, null, 2)}\n`);

  return {
    manifests,
    outputPath,
    payload
  };
}

function runBuildStaticUpdaterManifestCli({ argv = process.argv, env = process.env } = {}) {
  const downloadsRoot = readOption("downloads-root", env.DOWNLOADS_ROOT, argv);
  const outputPath = readOption("output-path", env.OUTPUT_PATH, argv);
  const releaseTag = readOption("release-tag", env.RELEASE_TAG, argv);
  const repo = readOption("repo", env.GITHUB_REPOSITORY, argv);
  const notes = readOption("notes", env.RELEASE_NOTES || "", argv);
  const assetDirectory = readOption("asset-directory", env.ASSET_DIRECTORY, argv);

  buildStaticUpdaterManifest({
    downloadsRoot,
    outputPath,
    releaseTag,
    repo,
    notes,
    assetDirectory
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    runBuildStaticUpdaterManifestCli();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
