#!/usr/bin/env node

import process from "node:process";

import { readBooleanOption, readOption } from "./cli-options.js";
import { readReleaseScope } from "./release-scope.js";
import { verifyPublishedRelease } from "./release-verification.js";

const downloadsRoot = readOption("downloads-root", process.env.DOWNLOADS_ROOT);
const assetDirectory = readOption("asset-directory", process.env.ASSET_DIRECTORY);
const releaseTag = readOption("release-tag", process.env.RELEASE_TAG);
const releaseScope = readReleaseScope();
const repo = readOption("repo", process.env.GITHUB_REPOSITORY);
const notes = readOption("notes", process.env.RELEASE_NOTES || "");
const signUpdater = readBooleanOption("sign-updater", process.env.SIGN_UPDATER ?? false);

const result = verifyPublishedRelease({
  downloadsRoot,
  assetDirectory,
  releaseTag,
  releaseScope,
  repo,
  signUpdater,
  notes
});

const updaterSummary = result.updaterEnabled
  ? `updater targets: ${result.updaterTargets.join(", ")}`
  : "updater disabled";

console.log(
  `Verified published release assets for ${releaseTag}: ${result.variantCount} variants, ${result.artifactCount} artifacts, ${updaterSummary}.`
);
