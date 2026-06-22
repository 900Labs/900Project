#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";

import { ensureEmptyDirectory, listFilesRecursive, loadReleaseManifests } from "./release-artifacts.js";

const downloadsRoot = process.env.DOWNLOADS_ROOT;
const outputDirectory = process.env.OUTPUT_DIR;
const releaseTag = process.env.RELEASE_TAG;

if (!downloadsRoot) {
  console.error("DOWNLOADS_ROOT is required");
  process.exit(1);
}

if (!outputDirectory) {
  console.error("OUTPUT_DIR is required");
  process.exit(1);
}

if (!releaseTag) {
  console.error("RELEASE_TAG is required");
  process.exit(1);
}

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

const manifests = loadReleaseManifests(downloadsRoot);
const manifestPayload = {
  release_tag: releaseTag,
  generated_at: new Date().toISOString(),
  manifests
};

fs.writeFileSync(
  path.join(outputDirectory, "release-index.json"),
  `${JSON.stringify(manifestPayload, null, 2)}\n`
);
