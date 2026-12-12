import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, createReadStream, lstatSync, mkdtempSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { getReleaseVariantPlan, validateStagedFileName } from "../release/release-artifacts.js";
import { baselines, installerMatrix, variantFiles } from "./plan.mjs";

export async function verifyFile(file, digest, size) {
  const info = lstatSync(file);
  assert.ok(info.isFile() && info.size > 0, "Expected a non-empty regular installer");
  if (size !== undefined) assert.equal(info.size, size, "Incorrect installer size");
  assert.match(digest, /^[0-9a-f]{64}$/);
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  assert.equal(hash.digest("hex"), digest, "Incorrect installer digest");
  console.log("Verified SHA-256", digest);
  return file;
}

export async function verifyStaged(directory, entry, signed) {
  const plan = getReleaseVariantPlan(entry.variant, { signUpdater: signed });
  assert.ok(lstatSync(directory).isDirectory());
  const manifestPath = join(directory, "release-manifest.json");
  assert.ok(lstatSync(manifestPath).isFile());
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  assert.equal(manifest.release_tag, "v" + entry.version);
  assert.equal(manifest.variant, entry.variant);
  assert.equal(manifest.platform, plan.platform);
  assert.equal(manifest.windows_flavor, plan.windowsFlavor);
  assert.equal(manifest.include_updater_artifacts, plan.includeUpdaterArtifacts);
  const bundles = manifest.artifacts.filter(item => item.kind === "standard-bundle");
  assert.deepEqual(bundles.map(item => item.staged_file_name).sort(), variantFiles(entry.variant, entry.version),
    "Unexpected or missing installer in staged variant");
  const file = validateStagedFileName(entry.file);
  const matches = manifest.artifacts.filter(item => item.staged_file_name === file);
  assert.equal(matches.length, 1, "Expected one matching staged installer");
  const [artifact] = matches;
  assert.equal(artifact.kind, "standard-bundle");
  assert.equal(artifact.variant, entry.variant);
  assert.equal(artifact.platform, plan.platform);
  assert.equal(artifact.windows_flavor, plan.windowsFlavor);
  assert.ok(Number.isSafeInteger(artifact.size_bytes) && artifact.size_bytes > 0);
  return verifyFile(join(directory, file), artifact.sha256, artifact.size_bytes);
}

async function downloadPinned(version, name) {
  const digest = baselines[version]?.hashes[validateStagedFileName(name)];
  assert.match(digest, /^[0-9a-f]{64}$/);
  const file = join(mkdtempSync(join(process.env.RUNNER_TEMP, "installer-")), name);
  const url = "https://github.com/900Labs/900Project/releases/download/v" + version + "/" + name;
  execFileSync("curl", ["-q", "-fsSL", "--proto", "=https", "--proto-redir", "=https",
    "--retry", "4", "--retry-all-errors", "--max-time", "480", "--output", file, url]);
  return verifyFile(file, digest);
}

async function prepare(env) {
  const replay = env.GITHUB_EVENT_NAME === "pull_request";
  const tag = replay ? env.LATEST_TAG : env.RELEASE_TAG;
  const entry = installerMatrix(tag, env.LATEST_TAG).include.find(row => row.id === env.CASE_ID);
  assert.ok(entry, "Unknown installer check");
  assert.ok(["true", "false"].includes(env.SIGN_UPDATER));
  const current = replay
    ? await downloadPinned(entry.version, entry.file)
    : await verifyStaged(resolve("candidate"), entry, env.SIGN_UPDATER === "true");
  const old = entry.oldVersion ? await downloadPinned(entry.oldVersion, entry.oldFile) : "";
  appendFileSync(env.GITHUB_OUTPUT, "current=" + current + "\nold=" + old + "\n");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await prepare(process.env);
  } catch {
    console.error("Installer retrieval or identity check failed for the selected release and variant.");
    process.exitCode = 1;
  }
}
