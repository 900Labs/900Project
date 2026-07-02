#!/usr/bin/env node

import process from "node:process";
import { pathToFileURL } from "node:url";

import { stageReleaseArtifacts } from "./release-artifacts.js";
import { readBooleanOption, readOption } from "./cli-options.js";

export function runStageReleaseArtifactsCli({ argv = process.argv, env = process.env } = {}) {
  const releaseTag = readOption("release-tag", env.RELEASE_TAG, argv);
  const variant = readOption("variant", env.RELEASE_VARIANT, argv);
  const bundleRoot = readOption(
    "bundle-root",
    env.BUNDLE_ROOT || "src-tauri/target/release/bundle",
    argv
  );
  const outputDirectory = readOption("output-dir", env.OUTPUT_DIR, argv);

  if (!releaseTag) {
    throw new Error("RELEASE_TAG is required");
  }

  if (!variant) {
    throw new Error("RELEASE_VARIANT is required");
  }

  if (!outputDirectory) {
    throw new Error("OUTPUT_DIR is required");
  }

  return stageReleaseArtifacts({
    bundleRoot,
    outputDirectory,
    releaseTag,
    variant,
    signUpdater: readBooleanOption("sign-updater", env.SIGN_UPDATER ?? false, argv)
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    runStageReleaseArtifactsCli();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
