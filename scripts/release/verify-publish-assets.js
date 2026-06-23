#!/usr/bin/env node

import process from "node:process";

import { parseBoolean } from "./release-artifacts.js";
import { verifyPublishedRelease } from "./release-verification.js";

function readOption(name, fallback) {
  const equalsPrefix = `--${name}=`;
  for (const argument of process.argv.slice(2)) {
    if (argument.startsWith(equalsPrefix)) {
      return argument.slice(equalsPrefix.length);
    }
  }

  const flag = `--${name}`;
  const index = process.argv.indexOf(flag);
  if (index >= 0 && process.argv[index + 1]) {
    return process.argv[index + 1];
  }

  return fallback;
}

const downloadsRoot = readOption("downloads-root", process.env.DOWNLOADS_ROOT);
const assetDirectory = readOption("asset-directory", process.env.ASSET_DIRECTORY);
const releaseTag = readOption("release-tag", process.env.RELEASE_TAG);
const repo = readOption("repo", process.env.GITHUB_REPOSITORY);
const notes = readOption("notes", process.env.RELEASE_NOTES || "");
const signUpdater = parseBoolean(readOption("sign-updater", process.env.SIGN_UPDATER), false);

const result = verifyPublishedRelease({
  downloadsRoot,
  assetDirectory,
  releaseTag,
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
