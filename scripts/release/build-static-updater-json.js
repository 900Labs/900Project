#!/usr/bin/env node

import fs from "node:fs";
import process from "node:process";

import { createUpdaterReleaseManifest, loadReleaseManifests } from "./release-artifacts.js";

const downloadsRoot = process.env.DOWNLOADS_ROOT;
const outputPath = process.env.OUTPUT_PATH;
const releaseTag = process.env.RELEASE_TAG;
const repo = process.env.GITHUB_REPOSITORY;
const notes = process.env.RELEASE_NOTES || "";
const assetDirectory = process.env.ASSET_DIRECTORY;

if (!downloadsRoot) {
  console.error("DOWNLOADS_ROOT is required");
  process.exit(1);
}

if (!outputPath) {
  console.error("OUTPUT_PATH is required");
  process.exit(1);
}

if (!releaseTag) {
  console.error("RELEASE_TAG is required");
  process.exit(1);
}

if (!repo) {
  console.error("GITHUB_REPOSITORY is required");
  process.exit(1);
}

if (!assetDirectory) {
  console.error("ASSET_DIRECTORY is required");
  process.exit(1);
}

const manifests = loadReleaseManifests(downloadsRoot);
const payload = createUpdaterReleaseManifest(manifests, {
  releaseTag,
  repo,
  notes,
  assetDirectory
});

fs.writeFileSync(outputPath, `${JSON.stringify(payload, null, 2)}\n`);
