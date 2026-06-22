#!/usr/bin/env node

import { copyFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";

import {
  RELEASE_SCHEMA_VERSION,
  buildReleaseDownloadUrl,
  ensureCleanDir,
  ensureDir,
  isDirectRun,
  isPublishableKind,
  listFilesRecursive,
  readJson,
  sha256ForFile,
  writeJson
} from "./release-artifacts.js";

export async function collectPublishAssets({ assetBaseUrl, inputDirectory, outputDirectory, releaseTag }) {
  const absoluteInputDirectory = path.resolve(inputDirectory);
  const absoluteOutputDirectory = path.resolve(outputDirectory);
  const absoluteAssetsDirectory = path.join(absoluteOutputDirectory, "assets");

  await ensureCleanDir(absoluteOutputDirectory);
  await ensureDir(absoluteAssetsDirectory);

  const manifestPaths = (await listFilesRecursive(absoluteInputDirectory))
    .filter((filePath) => path.basename(filePath) === "release-manifest.json")
    .sort((left, right) => left.localeCompare(right));

  if (!manifestPaths.length) {
    throw new Error(`No release-manifest.json files found under ${absoluteInputDirectory}`);
  }

  const variants = [];
  const assets = [];
  const updaters = [];
  const copiedAssets = new Map();
  let version = null;

  for (const manifestPath of manifestPaths) {
    const manifest = await readJson(manifestPath);
    if (manifest.schemaVersion !== RELEASE_SCHEMA_VERSION) {
      throw new Error(`Unsupported release manifest schema version in ${manifestPath}`);
    }
    if (manifest.releaseTag !== releaseTag) {
      throw new Error(
        `Release tag mismatch in ${manifestPath}: expected ${releaseTag}, got ${manifest.releaseTag}`
      );
    }

    if (!version) {
      version = manifest.version;
    } else if (version !== manifest.version) {
      throw new Error(
        `Version mismatch across release manifests: expected ${version}, got ${manifest.version}`
      );
    }

    const manifestRoot = path.dirname(manifestPath);
    variants.push({
      arch: manifest.arch,
      bundles: manifest.bundles,
      platform: manifest.platform,
      supportsUpdater: manifest.supportsUpdater,
      variant: manifest.variant
    });

    for (const file of manifest.files.filter((candidate) => isPublishableKind(candidate.kind))) {
      const sourcePath = path.join(manifestRoot, file.relativePath);
      const actualSha = await sha256ForFile(sourcePath);
      if (actualSha !== file.sha256) {
        throw new Error(`Checksum mismatch for ${sourcePath}`);
      }

      const destinationPath = path.join(absoluteAssetsDirectory, file.fileName);
      const existing = copiedAssets.get(file.fileName);
      if (existing) {
        if (existing.sha256 !== file.sha256) {
          throw new Error(`Publish asset name collision for ${file.fileName}`);
        }
      } else {
        await copyFile(sourcePath, destinationPath);
        copiedAssets.set(file.fileName, {
          sha256: file.sha256
        });
      }

      assets.push({
        arch: manifest.arch,
        fileName: file.fileName,
        kind: file.kind,
        platform: manifest.platform,
        relativePath: `assets/${file.fileName}`,
        sha256: file.sha256,
        sizeBytes: file.sizeBytes,
        variant: manifest.variant
      });
    }

    for (const updater of manifest.updaterArtifacts) {
      updaters.push({
        fileName: updater.fileName,
        platform: manifest.platform,
        platformKey: updater.platformKey,
        signatureFileName: updater.signatureFileName,
        signatureRelativePath: `assets/${updater.signatureFileName}`,
        url: buildReleaseDownloadUrl(assetBaseUrl, updater.fileName),
        variant: manifest.variant
      });
    }
  }

  const releaseIndex = {
    assetBaseUrl,
    assets,
    generatedAt: new Date().toISOString(),
    releaseTag,
    schemaVersion: RELEASE_SCHEMA_VERSION,
    updaters,
    variants,
    version
  };

  await writeJson(path.join(absoluteOutputDirectory, "release-index.json"), releaseIndex);
  return releaseIndex;
}

function parseCli() {
  const { values } = parseArgs({
    options: {
      "asset-base-url": {
        type: "string"
      },
      input: {
        type: "string"
      },
      output: {
        type: "string"
      },
      "release-tag": {
        type: "string"
      }
    }
  });

  if (!values["asset-base-url"]) {
    throw new Error("--asset-base-url is required");
  }
  if (!values.input) {
    throw new Error("--input is required");
  }
  if (!values.output) {
    throw new Error("--output is required");
  }
  if (!values["release-tag"]) {
    throw new Error("--release-tag is required");
  }

  return values;
}

async function main() {
  const args = parseCli();
  await collectPublishAssets({
    assetBaseUrl: args["asset-base-url"],
    inputDirectory: args.input,
    outputDirectory: args.output,
    releaseTag: args["release-tag"]
  });
}

if (isDirectRun(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
