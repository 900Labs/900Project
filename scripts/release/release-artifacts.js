import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { verifyNativeBundleIdentity } from "./native-bundle-identity.js";

export const RELEASE_VARIANTS = Object.freeze({
  linux: {
    variant: "linux",
    platform: "linux",
    updaterTarget: "linux-x86_64",
    windowsFlavor: null,
    supportsUpdaterArtifacts: true,
    configFiles: []
  },
  macos: {
    variant: "macos",
    platform: "macos",
    updaterTarget: "darwin-aarch64",
    windowsFlavor: null,
    supportsUpdaterArtifacts: true,
    configFiles: []
  },
  "macos-intel": {
    variant: "macos-intel",
    platform: "macos",
    updaterTarget: "darwin-x86_64",
    windowsFlavor: null,
    supportsUpdaterArtifacts: true,
    configFiles: []
  },
  "windows-online": {
    variant: "windows-online",
    platform: "windows",
    updaterTarget: "windows-x86_64",
    windowsFlavor: "online",
    supportsUpdaterArtifacts: true,
    configFiles: []
  },
  "windows-offline": {
    variant: "windows-offline",
    platform: "windows",
    updaterTarget: null,
    windowsFlavor: "offline-webview2",
    supportsUpdaterArtifacts: false,
    configFiles: ["src-tauri/tauri.windows.offline.conf.json"]
  }
});

const APPLE_ID_AUTH_ENV_KEYS = Object.freeze(["APPLE_ID", "APPLE_PASSWORD", "APPLE_TEAM_ID"]);
const APPLE_API_KEY_AUTH_ENV_KEYS = Object.freeze([
  "APPLE_API_KEY",
  "APPLE_API_ISSUER",
  "APPLE_API_KEY_PATH",
  "APPLE_API_KEY_CONTENT"
]);
const MACOS_SIGNING_ENV_KEYS = Object.freeze([
  "APPLE_CERTIFICATE",
  "APPLE_CERTIFICATE_PASSWORD",
  "APPLE_SIGNING_IDENTITY",
  "APPLE_PROVIDER_SHORT_NAME",
  ...APPLE_ID_AUTH_ENV_KEYS,
  ...APPLE_API_KEY_AUTH_ENV_KEYS
]);

function hasEnvValue(value) {
  return value !== undefined && value !== null && value !== "";
}

function hasAnyEnvValue(env, keys) {
  return keys.some((key) => hasEnvValue(env[key]));
}

function deleteEnvKeys(env, keys) {
  for (const key of keys) {
    delete env[key];
  }
}

export function parseBoolean(value, fallback = false) {
  if (value === undefined || value === null || value === "") {
    return fallback;
  }

  if (typeof value === "boolean") {
    return value;
  }

  const normalized = String(value).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) {
    return true;
  }

  if (["0", "false", "no", "off"].includes(normalized)) {
    return false;
  }

  throw new Error(`Invalid boolean value: ${value}`);
}

export function getReleaseVariantPlan(variant, { signUpdater = false } = {}) {
  const base = RELEASE_VARIANTS[variant];
  if (!base) {
    throw new Error(`Unknown release variant: ${variant}`);
  }

  const includeUpdaterArtifacts = Boolean(signUpdater && base.supportsUpdaterArtifacts);
  return {
    ...base,
    includeUpdaterArtifacts,
    configFiles: [
      ...base.configFiles,
      ...(includeUpdaterArtifacts ? ["src-tauri/tauri.release-updater.conf.json"] : [])
    ]
  };
}

export function resolveUpdaterBuildEnv(plan, env) {
  const nextEnv = { ...env };

  delete nextEnv.TAURI_SIGNING_PRIVATE_KEY;
  delete nextEnv.TAURI_SIGNING_PRIVATE_KEY_PASSWORD;
  delete nextEnv.NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY;
  delete nextEnv.NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS;

  if (!plan.includeUpdaterArtifacts) {
    return nextEnv;
  }

  if (!env.TAURI_SIGNING_PRIVATE_KEY) {
    throw new Error("TAURI_SIGNING_PRIVATE_KEY is required when SIGN_UPDATER=true");
  }

  if (!env.NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY) {
    throw new Error(
      "NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY is required when SIGN_UPDATER=true"
    );
  }

  nextEnv.NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY =
    env.NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY;
  nextEnv.TAURI_SIGNING_PRIVATE_KEY = env.TAURI_SIGNING_PRIVATE_KEY;

  if (env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD) {
    nextEnv.TAURI_SIGNING_PRIVATE_KEY_PASSWORD =
      env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD;
  }

  if (env.NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS) {
    nextEnv.NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS =
      env.NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS;
    return nextEnv;
  }

  if (!env.GITHUB_REPOSITORY) {
    throw new Error(
      "GITHUB_REPOSITORY or NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS is required when SIGN_UPDATER=true"
    );
  }

  nextEnv.NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS = `https://github.com/${env.GITHUB_REPOSITORY}/releases/latest/download/latest.json`;
  return nextEnv;
}

export function resolveMacosNotarizationConfig(plan, env) {
  if (plan.platform !== "macos" || !parseBoolean(env.NOTARIZE_MACOS, false)) {
    return { enabled: false };
  }

  if (!hasEnvValue(env.APPLE_CERTIFICATE)) {
    throw new Error("APPLE_CERTIFICATE is required when NOTARIZE_MACOS=true");
  }

  if (!hasEnvValue(env.APPLE_CERTIFICATE_PASSWORD)) {
    throw new Error("APPLE_CERTIFICATE_PASSWORD is required when NOTARIZE_MACOS=true");
  }

  const config = {
    enabled: true,
    certificate: env.APPLE_CERTIFICATE,
    certificatePassword: env.APPLE_CERTIFICATE_PASSWORD,
    signingIdentity: hasEnvValue(env.APPLE_SIGNING_IDENTITY)
      ? env.APPLE_SIGNING_IDENTITY
      : undefined,
    providerShortName: hasEnvValue(env.APPLE_PROVIDER_SHORT_NAME)
      ? env.APPLE_PROVIDER_SHORT_NAME
      : undefined
  };

  if (hasAnyEnvValue(env, APPLE_ID_AUTH_ENV_KEYS)) {
    const missing = APPLE_ID_AUTH_ENV_KEYS.filter((key) => !hasEnvValue(env[key]));
    if (missing.length > 0) {
      throw new Error(
        `${missing.join(", ")} required when NOTARIZE_MACOS=true with Apple ID notarization`
      );
    }

    return {
      ...config,
      auth: {
        type: "apple-id",
        appleId: env.APPLE_ID,
        password: env.APPLE_PASSWORD,
        teamId: env.APPLE_TEAM_ID
      }
    };
  }

  if (hasAnyEnvValue(env, APPLE_API_KEY_AUTH_ENV_KEYS)) {
    if (!hasEnvValue(env.APPLE_API_KEY)) {
      throw new Error("APPLE_API_KEY is required when NOTARIZE_MACOS=true with API key auth");
    }

    if (!hasEnvValue(env.APPLE_API_ISSUER)) {
      throw new Error(
        "APPLE_API_ISSUER is required when NOTARIZE_MACOS=true with API key auth"
      );
    }

    if (hasEnvValue(env.APPLE_API_KEY_CONTENT)) {
      return {
        ...config,
        auth: {
          type: "api-key-content",
          keyId: env.APPLE_API_KEY,
          issuer: env.APPLE_API_ISSUER,
          keyContent: env.APPLE_API_KEY_CONTENT
        }
      };
    }

    if (!hasEnvValue(env.APPLE_API_KEY_PATH)) {
      throw new Error(
        "APPLE_API_KEY_CONTENT or APPLE_API_KEY_PATH is required when NOTARIZE_MACOS=true with API key auth"
      );
    }

    return {
      ...config,
      auth: {
        type: "api-key-path",
        keyId: env.APPLE_API_KEY,
        issuer: env.APPLE_API_ISSUER,
        keyPath: env.APPLE_API_KEY_PATH
      }
    };
  }

  throw new Error(
    "NOTARIZE_MACOS=true requires either APPLE_ID/APPLE_PASSWORD/APPLE_TEAM_ID or APPLE_API_KEY/APPLE_API_ISSUER with APPLE_API_KEY_CONTENT or APPLE_API_KEY_PATH"
  );
}

export function prepareReleaseBuildEnv(
  plan,
  env,
  { writeFileSync = fs.writeFileSync } = {}
) {
  const childEnv = resolveUpdaterBuildEnv(plan, env);
  delete childEnv.NOTARIZE_MACOS;
  deleteEnvKeys(childEnv, MACOS_SIGNING_ENV_KEYS);

  const notarization = resolveMacosNotarizationConfig(plan, env);
  if (!notarization.enabled) {
    return {
      childEnv,
      cleanup() {}
    };
  }

  childEnv.APPLE_CERTIFICATE = notarization.certificate;
  childEnv.APPLE_CERTIFICATE_PASSWORD = notarization.certificatePassword;

  if (notarization.signingIdentity) {
    childEnv.APPLE_SIGNING_IDENTITY = notarization.signingIdentity;
  }

  if (notarization.providerShortName) {
    childEnv.APPLE_PROVIDER_SHORT_NAME = notarization.providerShortName;
  }

  if (notarization.auth.type === "apple-id") {
    childEnv.APPLE_ID = notarization.auth.appleId;
    childEnv.APPLE_PASSWORD = notarization.auth.password;
    childEnv.APPLE_TEAM_ID = notarization.auth.teamId;
    return {
      childEnv,
      cleanup() {}
    };
  }

  childEnv.APPLE_API_KEY = notarization.auth.keyId;
  childEnv.APPLE_API_ISSUER = notarization.auth.issuer;

  if (notarization.auth.type === "api-key-path") {
    childEnv.APPLE_API_KEY_PATH = notarization.auth.keyPath;
    return {
      childEnv,
      cleanup() {}
    };
  }

  const tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "900project-apple-api-key-"));
  const keyPath = path.join(tempDirectory, `AuthKey_${notarization.auth.keyId}.p8`);
  try {
    writeFileSync(keyPath, notarization.auth.keyContent, {
      encoding: "utf8",
      flag: "wx",
      mode: 0o600
    });
  } catch (error) {
    fs.rmSync(tempDirectory, { recursive: true, force: true });
    throw error;
  }
  childEnv.APPLE_API_KEY_PATH = keyPath;

  return {
    childEnv,
    cleanup() {
      fs.rmSync(tempDirectory, { recursive: true, force: true });
    }
  };
}

export function ensureEmptyDirectory(directoryPath) {
  fs.rmSync(directoryPath, { recursive: true, force: true });
  fs.mkdirSync(directoryPath, { recursive: true });
}

export function assertNoSymlinkComponents(
  targetPath,
  { allowMissingLeaf = false } = {}
) {
  let absolute = path.resolve(targetPath);
  if (process.platform === "darwin") {
    if (absolute === "/var" || absolute.startsWith("/var/")) {
      absolute = path.join("/private/var", absolute.slice("/var".length));
    } else if (absolute === "/tmp" || absolute.startsWith("/tmp/")) {
      absolute = path.join("/private/tmp", absolute.slice("/tmp".length));
    }
  }
  const parsed = path.parse(absolute);
  const components = absolute.slice(parsed.root.length).split(path.sep).filter(Boolean);
  let current = parsed.root;
  for (let index = 0; index < components.length; index += 1) {
    current = path.join(current, components[index]);
    let stats;
    try {
      stats = fs.lstatSync(current);
    } catch (error) {
      if (error?.code === "ENOENT" && allowMissingLeaf) {
        return;
      }
      throw error;
    }
    if (stats.isSymbolicLink()) {
      throw new Error(`Release path must not contain symlinks: ${current}`);
    }
  }
}

function isSameOrNestedPath(candidate, parent) {
  const relative = path.relative(parent, candidate);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== "..");
}

function canonicalizePotentialPath(targetPath) {
  const missing = [];
  let cursor = path.resolve(targetPath);
  while (!fs.existsSync(cursor)) {
    missing.unshift(path.basename(cursor));
    const parent = path.dirname(cursor);
    if (parent === cursor) {
      break;
    }
    cursor = parent;
  }
  return path.join(fs.realpathSync(cursor), ...missing);
}

export function validateDistinctReleaseRoots(sourceRoot, outputDirectory) {
  const source = path.resolve(sourceRoot);
  const output = path.resolve(outputDirectory);
  assertNoSymlinkComponents(source);
  assertNoSymlinkComponents(path.dirname(output), { allowMissingLeaf: true });
  assertNoSymlinkComponents(output, { allowMissingLeaf: true });
  const sourceStats = fs.lstatSync(source);
  if (!sourceStats.isDirectory()) {
    throw new Error(`Bundle root is not a directory: ${sourceRoot}`);
  }
  if (isSameOrNestedPath(output, source) || isSameOrNestedPath(source, output)) {
    throw new Error("Release source and output roots must not overlap");
  }
  const canonicalSource = fs.realpathSync(source);
  const canonicalOutput = canonicalizePotentialPath(output);
  if (
    isSameOrNestedPath(canonicalOutput, canonicalSource) ||
    isSameOrNestedPath(canonicalSource, canonicalOutput)
  ) {
    throw new Error("Canonical release source and output roots must not overlap");
  }
  return { source: canonicalSource, output: canonicalOutput };
}

export function validateStagedFileName(fileName, label = "staged_file_name") {
  if (
    typeof fileName !== "string" ||
    fileName.length === 0 ||
    fileName !== path.basename(fileName) ||
    fileName === "." ||
    fileName === ".." ||
    !/^[A-Za-z0-9][A-Za-z0-9._+()-]*$/.test(fileName)
  ) {
    throw new Error(`${label} must be a safe basename: ${String(fileName)}`);
  }
  return fileName;
}

export function replaceDirectoryAtomically(stagedDirectory, outputDirectory) {
  const backupDirectory = `${outputDirectory}.backup-${crypto.randomUUID()}`;
  const hadOutput = fs.existsSync(outputDirectory);
  try {
    if (hadOutput) {
      fs.renameSync(outputDirectory, backupDirectory);
    }
    fs.renameSync(stagedDirectory, outputDirectory);
    if (hadOutput) {
      fs.rmSync(backupDirectory, { recursive: true, force: true });
    }
  } catch (error) {
    if (!fs.existsSync(outputDirectory) && fs.existsSync(backupDirectory)) {
      fs.renameSync(backupDirectory, outputDirectory);
    }
    throw error;
  } finally {
    fs.rmSync(stagedDirectory, { recursive: true, force: true });
  }
}

export function listFilesRecursive(rootDirectory) {
  const canonicalRoot = fs.realpathSync(rootDirectory);
  const files = [];
  const pending = [rootDirectory];

  while (pending.length > 0) {
    const current = pending.pop();
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const absolutePath = path.join(current, entry.name);
      const entryStats = fs.lstatSync(absolutePath);
      if (entryStats.isSymbolicLink()) {
        const resolvedTarget = fs.realpathSync(absolutePath);
        if (isSameOrNestedPath(resolvedTarget, canonicalRoot)) {
          continue;
        }
        throw new Error(`Release directory contains a symlink: ${absolutePath}`);
      }
      if (entry.isDirectory()) {
        pending.push(absolutePath);
        continue;
      }

      if (entry.isFile()) {
        files.push(absolutePath);
      }
    }
  }

  files.sort();
  return files;
}

export function sha256File(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

function normalizeRelativePath(relativePath) {
  return relativePath.split(path.sep).join(path.posix.sep);
}

function shouldIgnoreBundleFile(relativePath) {
  return relativePath.includes(".app/");
}

function splitExtension(fileName) {
  const multiPartExtensions = [".app.tar.gz", ".tar.gz"];
  for (const extension of multiPartExtensions) {
    if (fileName.endsWith(extension)) {
      return {
        stem: fileName.slice(0, -extension.length),
        extension
      };
    }
  }

  const extension = path.extname(fileName);
  if (!extension) {
    return {
      stem: fileName,
      extension: ""
    };
  }

  return {
    stem: fileName.slice(0, -extension.length),
    extension
  };
}

function appendSuffixBeforeExtension(fileName, suffix) {
  const { stem, extension } = splitExtension(fileName);
  return `${stem}${suffix}${extension}`;
}

export function stageFileNameForPlan(fileName, plan) {
  validateStagedFileName(fileName, "artifact file name");
  const signatureExtension = fileName.endsWith(".sig") ? ".sig" : "";
  const subjectFileName = signatureExtension ? fileName.slice(0, -signatureExtension.length) : fileName;
  if (plan.variant === "windows-offline") {
    return `${appendSuffixBeforeExtension(subjectFileName, "-offline-webview2")}${signatureExtension}`;
  }
  if (plan.platform === "macos" && isMacUpdaterBundle(subjectFileName)) {
    const architecture = plan.variant === "macos-intel" ? "x64" : "aarch64";
    return `${appendSuffixBeforeExtension(subjectFileName, `_${architecture}`)}${signatureExtension}`;
  }
  return fileName;
}

function isLinuxStandardBundle(fileName) {
  return fileName.endsWith(".AppImage") || fileName.endsWith(".deb") || fileName.endsWith(".rpm");
}

function isWindowsStandardBundle(fileName) {
  return fileName.endsWith(".exe") || fileName.endsWith(".msi");
}

function isMacStandardBundle(fileName) {
  return fileName.endsWith(".dmg");
}

function isMacUpdaterBundle(fileName) {
  return fileName.endsWith(".app.tar.gz");
}

function isUpdaterSignature(fileName) {
  return fileName.endsWith(".sig");
}

function isPotentialUpdaterCarrier(fileName, plan) {
  if (!plan.includeUpdaterArtifacts) {
    return false;
  }

  if (plan.platform === "linux") {
    return fileName.endsWith(".AppImage");
  }

  if (plan.platform === "macos") {
    return fileName.endsWith(".app.tar.gz");
  }

  if (plan.platform === "windows") {
    return fileName.endsWith(".exe") || fileName.endsWith(".msi");
  }

  return false;
}

export function classifyBundleArtifact(relativePath, plan) {
  const normalizedPath = normalizeRelativePath(relativePath);
  if (shouldIgnoreBundleFile(normalizedPath)) {
    return null;
  }

  const fileName = path.posix.basename(normalizedPath);
  if (isUpdaterSignature(fileName)) {
    if (!plan.includeUpdaterArtifacts) {
      return null;
    }

    const subjectFileName = fileName.slice(0, -4);
    return {
      kind: "updater-signature",
      fileName,
      stagedFileName: stageFileNameForPlan(fileName, plan),
      sourceRelativePath: normalizedPath,
      subjectFileName,
      subjectStagedFileName: stageFileNameForPlan(subjectFileName, plan),
      updaterTarget: plan.updaterTarget
    };
  }

  if (plan.platform === "linux" && isLinuxStandardBundle(fileName)) {
    return {
      kind: "standard-bundle",
      fileName,
      stagedFileName: stageFileNameForPlan(fileName, plan),
      sourceRelativePath: normalizedPath,
      subjectFileName: null,
      subjectStagedFileName: null,
      updaterTarget: isPotentialUpdaterCarrier(fileName, plan) ? plan.updaterTarget : null
    };
  }

  if (plan.platform === "macos" && isMacUpdaterBundle(fileName)) {
    if (!plan.includeUpdaterArtifacts) {
      return null;
    }

    return {
      kind: "updater-bundle",
      fileName,
      stagedFileName: stageFileNameForPlan(fileName, plan),
      sourceRelativePath: normalizedPath,
      subjectFileName: null,
      subjectStagedFileName: null,
      updaterTarget: isPotentialUpdaterCarrier(fileName, plan) ? plan.updaterTarget : null
    };
  }

  if (plan.platform === "macos" && isMacStandardBundle(fileName)) {
    return {
      kind: "standard-bundle",
      fileName,
      stagedFileName: stageFileNameForPlan(fileName, plan),
      sourceRelativePath: normalizedPath,
      subjectFileName: null,
      subjectStagedFileName: null,
      updaterTarget: null
    };
  }

  if (plan.platform === "windows" && isWindowsStandardBundle(fileName)) {
    return {
      kind: "standard-bundle",
      fileName,
      stagedFileName: stageFileNameForPlan(fileName, plan),
      sourceRelativePath: normalizedPath,
      subjectFileName: null,
      subjectStagedFileName: null,
      updaterTarget: isPotentialUpdaterCarrier(fileName, plan) ? plan.updaterTarget : null
    };
  }

  return null;
}

export function collectReleaseArtifacts(bundleRoot, plan) {
  assertNoSymlinkComponents(bundleRoot);
  const canonicalRoot = fs.realpathSync(bundleRoot);
  const artifacts = [];
  const seenStagedNames = new Set();

  for (const absolutePath of listFilesRecursive(bundleRoot)) {
    const canonicalPath = fs.realpathSync(absolutePath);
    if (!isSameOrNestedPath(canonicalPath, canonicalRoot) || canonicalPath === canonicalRoot) {
      throw new Error(`Release artifact escapes bundle root: ${absolutePath}`);
    }
    const relativePath = path.relative(bundleRoot, absolutePath);
    const classification = classifyBundleArtifact(relativePath, plan);
    if (!classification) {
      continue;
    }

    if (seenStagedNames.has(classification.stagedFileName)) {
      throw new Error(`Duplicate staged artifact name: ${classification.stagedFileName}`);
    }

    validateStagedFileName(classification.stagedFileName);

    seenStagedNames.add(classification.stagedFileName);
    artifacts.push({
      ...classification,
      absolutePath
    });
  }

  artifacts.sort((left, right) => left.stagedFileName.localeCompare(right.stagedFileName));
  return artifacts;
}

export function stageReleaseArtifacts({
  bundleRoot,
  outputDirectory,
  releaseTag,
  variant,
  signUpdater = false
}) {
  const plan = getReleaseVariantPlan(variant, { signUpdater });
  const roots = validateDistinctReleaseRoots(bundleRoot, outputDirectory);
  if (plan.platform === "macos") {
    verifyNativeBundleIdentity({ bundleRoot: roots.source });
  }
  fs.mkdirSync(path.dirname(roots.output), { recursive: true });
  const stagedDirectory = path.join(
    path.dirname(roots.output),
    `.${path.basename(roots.output)}.stage-${crypto.randomUUID()}`
  );
  fs.mkdirSync(stagedDirectory, { recursive: false });

  const artifacts = collectReleaseArtifacts(roots.source, plan);
  const manifestArtifacts = [];
  let manifest;
  try {
    for (const artifact of artifacts) {
      const stagedFileName = validateStagedFileName(artifact.stagedFileName);
      const stagedPath = path.join(stagedDirectory, stagedFileName);
      fs.copyFileSync(artifact.absolutePath, stagedPath, fs.constants.COPYFILE_EXCL);
      const stats = fs.lstatSync(stagedPath);
      if (!stats.isFile() || stats.isSymbolicLink()) {
        throw new Error(`Staged artifact is not a regular file: ${stagedFileName}`);
      }
      manifestArtifacts.push({
        file_name: artifact.fileName,
        staged_file_name: stagedFileName,
        source_relative_path: artifact.sourceRelativePath,
        kind: artifact.kind,
        platform: plan.platform,
        variant: plan.variant,
        windows_flavor: plan.windowsFlavor,
        updater_target: artifact.updaterTarget,
        subject_file_name: artifact.subjectFileName,
        subject_staged_file_name: artifact.subjectStagedFileName,
        sha256: sha256File(stagedPath),
        size_bytes: stats.size
      });
    }

    const artifactsByName = new Map(
      manifestArtifacts.map((artifact) => [artifact.staged_file_name, artifact])
    );
    for (const signature of manifestArtifacts.filter(
      (artifact) => artifact.kind === "updater-signature"
    )) {
      const subjectName = validateStagedFileName(
        signature.subject_staged_file_name,
        "subject_staged_file_name"
      );
      const subject = artifactsByName.get(subjectName);
      if (!subject || subject.kind === "updater-signature") {
        throw new Error(`Updater signature subject is missing or invalid: ${subjectName}`);
      }
      if (subject.updater_target !== signature.updater_target) {
        throw new Error(`Updater signature target does not match subject: ${signature.staged_file_name}`);
      }
      const signaturePath = path.join(stagedDirectory, signature.staged_file_name);
      if (!fs.readFileSync(signaturePath, "utf8").trim()) {
        throw new Error(`Updater signature is empty: ${signature.staged_file_name}`);
      }
      if (sha256File(path.join(stagedDirectory, subjectName)) !== subject.sha256) {
        throw new Error(`Updater subject digest drifted during staging: ${subjectName}`);
      }
      if (sha256File(signaturePath) !== signature.sha256) {
        throw new Error(`Updater signature digest drifted during staging: ${signature.staged_file_name}`);
      }
    }

    manifest = {
      release_tag: releaseTag,
      generated_at: new Date().toISOString(),
      variant: plan.variant,
      platform: plan.platform,
      windows_flavor: plan.windowsFlavor,
      include_updater_artifacts: plan.includeUpdaterArtifacts,
      artifacts: manifestArtifacts
    };

    const stagedManifestPath = path.join(stagedDirectory, "release-manifest.json");
    fs.writeFileSync(stagedManifestPath, `${JSON.stringify(manifest, null, 2)}\n`, {
      flag: "wx"
    });
    replaceDirectoryAtomically(stagedDirectory, roots.output);
  } catch (error) {
    fs.rmSync(stagedDirectory, { recursive: true, force: true });
    throw error;
  }

  const manifestPath = path.join(roots.output, "release-manifest.json");

  return {
    plan,
    manifest,
    manifestPath
  };
}

export function loadReleaseManifestsWithPaths(downloadsRoot) {
  const locations = [];

  for (const absolutePath of listFilesRecursive(downloadsRoot)) {
    if (path.basename(absolutePath) !== "release-manifest.json") {
      continue;
    }

    locations.push({
      manifestPath: absolutePath,
      manifest: JSON.parse(fs.readFileSync(absolutePath, "utf8"))
    });
  }

  locations.sort((left, right) => left.manifest.variant.localeCompare(right.manifest.variant));
  return locations;
}

export function loadReleaseManifests(downloadsRoot) {
  return loadReleaseManifestsWithPaths(downloadsRoot).map((location) => location.manifest);
}

export function createUpdaterReleaseManifest(
  manifests,
  { releaseTag, repo, notes = "", assetDirectory }
) {
  if (!assetDirectory) {
    throw new Error("assetDirectory is required");
  }
  assertNoSymlinkComponents(assetDirectory);
  const canonicalAssetDirectory = fs.realpathSync(assetDirectory);

  const version = releaseTag.startsWith("v") ? releaseTag.slice(1) : releaseTag;
  const platforms = {};

  const allArtifacts = manifests.flatMap((manifest) =>
    manifest.artifacts.map((artifact) => ({
      ...artifact,
      variant_manifest: manifest.variant
    }))
  );
  const artifactsByName = new Map();
  for (const artifact of allArtifacts) {
    const fileName = validateStagedFileName(artifact.staged_file_name);
    if (artifactsByName.has(fileName)) {
      throw new Error(`Duplicate updater manifest artifact name: ${fileName}`);
    }
    artifactsByName.set(fileName, artifact);
  }
  for (const signature of allArtifacts.filter(
    (artifact) => artifact.kind === "updater-signature"
  )) {
    const subjectName = validateStagedFileName(
      signature.subject_staged_file_name,
      "subject_staged_file_name"
    );
    const subject = artifactsByName.get(subjectName);
    if (!subject || subject.kind === "updater-signature") {
      throw new Error(`Updater signature has missing or invalid subject: ${subjectName}`);
    }
    if (
      signature.staged_file_name !== `${subjectName}.sig` ||
      signature.updater_target !== subject.updater_target ||
      signature.variant_manifest !== subject.variant_manifest
    ) {
      throw new Error(
        `Updater signature relationship is invalid: ${signature.staged_file_name}`
      );
    }
  }

  const collectUpdaterPairs = (matcher) => {
    const signatures = allArtifacts.filter(
      (artifact) =>
        artifact.kind === "updater-signature" &&
        matcher(artifact.subject_staged_file_name)
    );

    return signatures
      .map((signature) => {
        const subject = artifactsByName.get(signature.subject_staged_file_name);
        return {
          subjectFileName: signature.subject_staged_file_name,
          signatureFileName: signature.staged_file_name,
          target: signature.updater_target,
          subjectSha256: subject?.sha256,
          signatureSha256: signature.sha256,
          subjectTarget: subject?.updater_target,
          validSubject: Boolean(subject && subject.kind !== "updater-signature")
        };
      })
      .filter(
        (pair) =>
          typeof pair.subjectFileName === "string" &&
          typeof pair.signatureFileName === "string" &&
          typeof pair.target === "string" &&
          pair.validSubject &&
          pair.subjectTarget === pair.target
      )
      .sort((left, right) => left.target.localeCompare(right.target));
  };

  const addUpdaterPair = (pair) => {
    validateStagedFileName(pair.subjectFileName, "subject_staged_file_name");
    validateStagedFileName(pair.signatureFileName, "signature staged_file_name");
    const signaturePath = path.join(canonicalAssetDirectory, pair.signatureFileName);
    const subjectPath = path.join(canonicalAssetDirectory, pair.subjectFileName);
    const canonicalSignaturePath = fs.realpathSync(signaturePath);
    const canonicalSubjectPath = fs.realpathSync(subjectPath);
    if (!isSameOrNestedPath(canonicalSignaturePath, canonicalAssetDirectory)) {
      throw new Error(`Updater signature escapes asset directory: ${pair.signatureFileName}`);
    }
    if (!isSameOrNestedPath(canonicalSubjectPath, canonicalAssetDirectory)) {
      throw new Error(`Updater subject escapes asset directory: ${pair.subjectFileName}`);
    }
    const signature = fs.readFileSync(canonicalSignaturePath, "utf8").trim();
    if (!signature) {
      throw new Error(`Updater signature is empty: ${pair.signatureFileName}`);
    }
    if (sha256File(canonicalSignaturePath) !== pair.signatureSha256) {
      throw new Error(`Updater signature digest mismatch: ${pair.signatureFileName}`);
    }
    if (sha256File(canonicalSubjectPath) !== pair.subjectSha256) {
      throw new Error(`Updater subject digest mismatch: ${pair.subjectFileName}`);
    }
    if (platforms[pair.target]) {
      throw new Error(`Duplicate updater target: ${pair.target}`);
    }
    platforms[pair.target] = {
      signature,
      url: `https://github.com/${repo}/releases/download/${releaseTag}/${encodeURIComponent(pair.subjectFileName)}`
    };
  };

  const linuxPairs = collectUpdaterPairs((subject) => subject?.endsWith(".AppImage"));
  for (const pair of linuxPairs) {
    addUpdaterPair(pair);
  }

  const macPairs = collectUpdaterPairs((subject) => subject?.endsWith(".app.tar.gz"));
  for (const pair of macPairs) {
    addUpdaterPair(pair);
  }

  const windowsExePairs = collectUpdaterPairs((subject) => subject?.endsWith(".exe"));
  const windowsMsiPairs = collectUpdaterPairs((subject) => subject?.endsWith(".msi"));
  const windowsPair = windowsExePairs[0] ?? windowsMsiPairs[0] ?? null;
  if (windowsPair) {
    addUpdaterPair(windowsPair);
  }

  if (Object.keys(platforms).length === 0) {
    throw new Error("No updater artifacts were available to build latest.json");
  }

  const payload = {
    version,
    notes,
    pub_date: new Date().toISOString(),
    platforms
  };

  if (!notes) {
    delete payload.notes;
  }

  return payload;
}
