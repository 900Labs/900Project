import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

const RELEASE_TAG = /^v(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

export function isReleaseVersionTag(releaseTag) {
  return typeof releaseTag === "string" &&
    releaseTag.trim() === releaseTag &&
    RELEASE_TAG.test(releaseTag);
}

function readJson(repoRoot, relativePath) {
  return JSON.parse(fs.readFileSync(path.join(repoRoot, relativePath), "utf8"));
}

export function defaultReleaseTag(repoRoot = process.cwd()) {
  return `v${readJson(repoRoot, "package.json").version}`;
}

export function verifyReleaseVersions({ repoRoot = process.cwd(), releaseTag } = {}) {
  const id = "release-versions";
  if (!isReleaseVersionTag(releaseTag)) {
    return { id, status: "failed", summary: "Release tag must be a version tag such as v0.1.1", releaseTag };
  }

  const cargoManifest = fs.readFileSync(path.join(repoRoot, "src-tauri", "Cargo.toml"), "utf8");
  const cargoPackage = cargoManifest.split(/^\[package\][\t ]*\r?\n/m)[1]?.split(/^\[/m)[0];
  const expectedVersion = releaseTag.slice(1);
  const versions = {
    "package.json": readJson(repoRoot, "package.json").version,
    "src-tauri/tauri.conf.json": readJson(repoRoot, "src-tauri/tauri.conf.json").version,
    "src-tauri/Cargo.toml": cargoPackage?.match(/^\s*version\s*=\s*"([^"]+)"/m)?.[1] ?? null
  };
  const matches = Object.values(versions).every((version) => version === expectedVersion);
  return {
    id,
    status: matches ? "ok" : "failed",
    summary: matches
      ? `Release versions match ${releaseTag}`
      : `Release versions must all equal ${expectedVersion} for ${releaseTag}`,
    releaseTag,
    expectedVersion,
    versions
  };
}

export function requireReleaseVersions(options) {
  const result = verifyReleaseVersions(options);
  if (result.status !== "ok") {
    const versions = Object.entries(result.versions ?? {})
      .map(([name, version]) => `${name}=${version ?? "missing"}`);
    throw new Error([result.summary, ...versions].join("\n"));
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(requireReleaseVersions({ releaseTag: process.env.RELEASE_TAG }).summary);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
