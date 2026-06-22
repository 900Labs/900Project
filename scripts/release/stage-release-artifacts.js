#!/usr/bin/env node

import { parseArgs } from "node:util";
import path from "node:path";
import { readFile, stat } from "node:fs/promises";

import {
  RELEASE_APP_NAME,
  RELEASE_SCHEMA_VERSION,
  classifyReleaseFile,
  copyFileWithMetadata,
  deriveUpdaterArtifacts,
  ensureCleanDir,
  ensureDir,
  getReleaseVariant,
  isDirectRun,
  listFilesRecursive,
  normalizeArch,
  renameVariantRelativePath,
  sha256ForFile,
  toPosixPath,
  writeJson
} from "./release-artifacts.js";

async function readPackageVersion() {
  const manifest = JSON.parse(await readFile("package.json", "utf8"));
  if (!manifest.version) {
    throw new Error("package.json is missing version");
  }
  return manifest.version;
}

export async function stageReleaseArtifacts({
  outputDirectory,
  releaseTag,
  runnerArch,
  sourceDirectory,
  variantName,
  version
}) {
  const variant = getReleaseVariant(variantName);
  const normalizedArch = normalizeArch(runnerArch);
  const absoluteSourceDirectory = path.resolve(sourceDirectory);
  const absoluteOutputDirectory = path.resolve(outputDirectory);
  const absoluteBundleDirectory = path.join(absoluteOutputDirectory, "bundle");

  await ensureCleanDir(absoluteOutputDirectory);
  await ensureDir(absoluteBundleDirectory);

  const sourceFiles = await listFilesRecursive(absoluteSourceDirectory);
  const stagedFiles = [];

  for (const sourcePath of sourceFiles) {
    const sourceRelativePath = toPosixPath(path.relative(absoluteSourceDirectory, sourcePath));
    const stagedRelativePath = renameVariantRelativePath(sourceRelativePath, variantName);
    const destinationPath = path.join(absoluteBundleDirectory, stagedRelativePath);

    await copyFileWithMetadata(sourcePath, destinationPath);

    const destinationStats = await stat(destinationPath);
    const manifestRelativePath = path.posix.join("bundle", stagedRelativePath);

    stagedFiles.push({
      fileName: path.posix.basename(stagedRelativePath),
      kind: classifyReleaseFile(stagedRelativePath),
      originalRelativePath: sourceRelativePath,
      relativePath: manifestRelativePath,
      sha256: await sha256ForFile(destinationPath),
      sizeBytes: destinationStats.size
    });
  }

  const manifest = {
    appName: RELEASE_APP_NAME,
    arch: normalizedArch,
    bundles: variant.bundles,
    files: stagedFiles,
    platform: variant.platform,
    releaseTag,
    schemaVersion: RELEASE_SCHEMA_VERSION,
    supportsUpdater: variant.supportsUpdater,
    updaterArtifacts: deriveUpdaterArtifacts(stagedFiles, variant.platform, normalizedArch),
    variant: variantName,
    version
  };

  await writeJson(path.join(absoluteOutputDirectory, "release-manifest.json"), manifest);
  return manifest;
}

function parseCli() {
  const { values } = parseArgs({
    options: {
      output: {
        type: "string"
      },
      "release-tag": {
        type: "string"
      },
      "runner-arch": {
        type: "string",
        default: process.env.RUNNER_ARCH || process.arch
      },
      source: {
        type: "string",
        default: "src-tauri/target/release/bundle"
      },
      variant: {
        type: "string"
      },
      version: {
        type: "string"
      }
    }
  });

  if (!values.variant) {
    throw new Error("--variant is required");
  }
  if (!values["release-tag"]) {
    throw new Error("--release-tag is required");
  }
  if (!values.output) {
    throw new Error("--output is required");
  }

  return values;
}

async function main() {
  const args = parseCli();
  await stageReleaseArtifacts({
    outputDirectory: args.output,
    releaseTag: args["release-tag"],
    runnerArch: args["runner-arch"],
    sourceDirectory: args.source,
    variantName: args.variant,
    version: args.version || (await readPackageVersion())
  });
}

if (isDirectRun(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
