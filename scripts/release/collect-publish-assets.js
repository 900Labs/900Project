#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { ensureEmptyDirectory, listFilesRecursive, loadReleaseManifests } from "./release-artifacts.js";
import { readOption } from "./cli-options.js";
import { assertManifestVariants, readReleaseScope } from "./release-scope.js";

export function collectPublishAssets({
  downloadsRoot,
  outputDirectory,
  releaseTag,
  releaseScope = "all",
  generatedAt = new Date().toISOString()
}) {
  if (!downloadsRoot) {
    throw new Error("DOWNLOADS_ROOT is required");
  }

  if (!outputDirectory) {
    throw new Error("OUTPUT_DIR is required");
  }

  if (!releaseTag) {
    throw new Error("RELEASE_TAG is required");
  }

  const manifests = loadReleaseManifests(downloadsRoot);
  assertManifestVariants(manifests, releaseScope);
  ensureEmptyDirectory(outputDirectory);

  const seenFileNames = new Set();
  for (const absolutePath of listFilesRecursive(downloadsRoot)) {
    if (path.basename(absolutePath) === "release-manifest.json") {
      continue;
    }

    const fileName = path.basename(absolutePath);
    if (seenFileNames.has(fileName)) {
      throw new Error(`Duplicate publish artifact file name: ${fileName}`);
    }

    seenFileNames.add(fileName);
    fs.copyFileSync(absolutePath, path.join(outputDirectory, fileName));
  }

  const manifestPayload = {
    release_tag: releaseTag,
    release_scope: releaseScope,
    generated_at: generatedAt,
    manifests
  };

  const releaseIndexPath = path.join(outputDirectory, "release-index.json");
  fs.writeFileSync(releaseIndexPath, `${JSON.stringify(manifestPayload, null, 2)}\n`);

  return {
    artifactCount: seenFileNames.size,
    manifests,
    outputDirectory,
    releaseIndexPath
  };
}

function runCollectPublishAssetsCli({ argv = process.argv, env = process.env } = {}) {
  const downloadsRoot = readOption("downloads-root", env.DOWNLOADS_ROOT, argv);
  const outputDirectory = readOption("output-dir", env.OUTPUT_DIR, argv);
  const releaseTag = readOption("release-tag", env.RELEASE_TAG, argv);
  const releaseScope = readReleaseScope(argv, env);

  collectPublishAssets({
    downloadsRoot,
    outputDirectory,
    releaseTag,
    releaseScope
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    runCollectPublishAssetsCli();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
