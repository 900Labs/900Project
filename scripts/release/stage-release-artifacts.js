#!/usr/bin/env node

import process from "node:process";

import { parseBoolean, stageReleaseArtifacts } from "./release-artifacts.js";

const releaseTag = process.env.RELEASE_TAG;
const variant = process.env.RELEASE_VARIANT;
const bundleRoot = process.env.BUNDLE_ROOT || "src-tauri/target/release/bundle";
const outputDirectory = process.env.OUTPUT_DIR;

if (!releaseTag) {
  console.error("RELEASE_TAG is required");
  process.exit(1);
}

if (!variant) {
  console.error("RELEASE_VARIANT is required");
  process.exit(1);
}

if (!outputDirectory) {
  console.error("OUTPUT_DIR is required");
  process.exit(1);
}

stageReleaseArtifacts({
  bundleRoot,
  outputDirectory,
  releaseTag,
  variant,
  signUpdater: parseBoolean(process.env.SIGN_UPDATER, false)
});
