import crypto from "node:crypto";
import fs from "node:fs";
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

  const findUpdaterPair = (matcher) => {
    const signature = allArtifacts.find(
      (artifact) => artifact.kind === "updater-signature" && matcher(artifact.subject_staged_file_name)
    );

    if (!signature) {
      return null;
    }

    return {
      subjectFileName: signature.subject_staged_file_name,
      signatureFileName: signature.staged_file_name,
      target: signature.updater_target
    };
  };

  const linuxPair = findUpdaterPair((subject) => subject?.endsWith(".AppImage"));
  if (linuxPair) {
    platforms[linuxPair.target] = {
      signature: fs
        .readFileSync(path.join(assetDirectory, linuxPair.signatureFileName), "utf8")
        .trim(),
      url: `https://github.com/${repo}/releases/download/${releaseTag}/${encodeURIComponent(linuxPair.subjectFileName)}`
    };
  }

  const macPair = findUpdaterPair((subject) => subject?.endsWith(".app.tar.gz"));
  if (macPair) {
    platforms[macPair.target] = {
      signature: fs
        .readFileSync(path.join(assetDirectory, macPair.signatureFileName), "utf8")
        .trim(),
      url: `https://github.com/${repo}/releases/download/${releaseTag}/${encodeURIComponent(macPair.subjectFileName)}`
    };
  }

  const windowsPair =
    findUpdaterPair((subject) => subject?.endsWith(".exe")) ||
    findUpdaterPair((subject) => subject?.endsWith(".msi"));
  if (windowsPair) {
    platforms[windowsPair.target] = {
      signature: fs
        .readFileSync(path.join(assetDirectory, windowsPair.signatureFileName), "utf8")
        .trim(),
      url: `https://github.com/${repo}/releases/download/${releaseTag}/${encodeURIComponent(windowsPair.subjectFileName)}`
    };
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
