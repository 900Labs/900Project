import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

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

export function prepareReleaseBuildEnv(plan, env) {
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
  fs.writeFileSync(keyPath, notarization.auth.keyContent, "utf8");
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

export function listFilesRecursive(rootDirectory) {
  const files = [];
  const pending = [rootDirectory];

  while (pending.length > 0) {
    const current = pending.pop();
    const entries = fs.readdirSync(current, { withFileTypes: true });
    for (const entry of entries) {
      const absolutePath = path.join(current, entry.name);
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
  if (plan.variant !== "windows-offline") {
    return fileName;
  }

  if (fileName.endsWith(".sig")) {
    const subjectFileName = fileName.slice(0, -4);
    return `${appendSuffixBeforeExtension(subjectFileName, "-offline-webview2")}.sig`;
  }

  return appendSuffixBeforeExtension(fileName, "-offline-webview2");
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
  const artifacts = [];
  const seenStagedNames = new Set();

  for (const absolutePath of listFilesRecursive(bundleRoot)) {
    const relativePath = path.relative(bundleRoot, absolutePath);
    const classification = classifyBundleArtifact(relativePath, plan);
    if (!classification) {
      continue;
    }

    if (seenStagedNames.has(classification.stagedFileName)) {
      throw new Error(`Duplicate staged artifact name: ${classification.stagedFileName}`);
    }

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
  ensureEmptyDirectory(outputDirectory);

  const artifacts = collectReleaseArtifacts(bundleRoot, plan);
  const manifestArtifacts = [];

  for (const artifact of artifacts) {
    const stagedPath = path.join(outputDirectory, artifact.stagedFileName);
    fs.copyFileSync(artifact.absolutePath, stagedPath);
    const stats = fs.statSync(stagedPath);
    manifestArtifacts.push({
      file_name: artifact.fileName,
      staged_file_name: artifact.stagedFileName,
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

  const manifest = {
    release_tag: releaseTag,
    generated_at: new Date().toISOString(),
    variant: plan.variant,
    platform: plan.platform,
    windows_flavor: plan.windowsFlavor,
    include_updater_artifacts: plan.includeUpdaterArtifacts,
    artifacts: manifestArtifacts
  };

  const manifestPath = path.join(outputDirectory, "release-manifest.json");
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  return {
    plan,
    manifest,
    manifestPath
  };
}

export function loadReleaseManifests(downloadsRoot) {
  const manifests = [];

  for (const absolutePath of listFilesRecursive(downloadsRoot)) {
    if (path.basename(absolutePath) !== "release-manifest.json") {
      continue;
    }

    manifests.push(JSON.parse(fs.readFileSync(absolutePath, "utf8")));
  }

  manifests.sort((left, right) => left.variant.localeCompare(right.variant));
  return manifests;
}

export function createUpdaterReleaseManifest(
  manifests,
  { releaseTag, repo, notes = "", assetDirectory }
) {
  if (!assetDirectory) {
    throw new Error("assetDirectory is required");
  }

  const version = releaseTag.startsWith("v") ? releaseTag.slice(1) : releaseTag;
  const platforms = {};

  const allArtifacts = manifests.flatMap((manifest) =>
    manifest.artifacts.map((artifact) => ({
      ...artifact,
      variant_manifest: manifest.variant
    }))
  );

  const collectUpdaterPairs = (matcher) => {
    const signatures = allArtifacts.filter(
      (artifact) =>
        artifact.kind === "updater-signature" &&
        matcher(artifact.subject_staged_file_name)
    );

    return signatures
      .map((signature) => ({
        subjectFileName: signature.subject_staged_file_name,
        signatureFileName: signature.staged_file_name,
        target: signature.updater_target
      }))
      .filter(
        (pair) =>
          typeof pair.subjectFileName === "string" &&
          typeof pair.signatureFileName === "string" &&
          typeof pair.target === "string"
      )
      .sort((left, right) => left.target.localeCompare(right.target));
  };

  const addUpdaterPair = (pair) => {
    platforms[pair.target] = {
      signature: fs
        .readFileSync(path.join(assetDirectory, pair.signatureFileName), "utf8")
        .trim(),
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
