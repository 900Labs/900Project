import { createHash } from "node:crypto";
import { chmod, copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const RELEASE_SCHEMA_VERSION = 1;
export const RELEASE_APP_NAME = "900Project";

export const RELEASE_VARIANTS = {
  linux: {
    name: "linux",
    platform: "linux",
    bundles: ["appimage", "deb"],
    supportsUpdater: true,
    extraConfigs: []
  },
  macos: {
    name: "macos",
    platform: "darwin",
    bundles: ["app", "dmg"],
    supportsUpdater: true,
    extraConfigs: []
  },
  "windows-online": {
    name: "windows-online",
    platform: "windows",
    bundles: ["nsis"],
    supportsUpdater: true,
    extraConfigs: []
  },
  "windows-offline": {
    name: "windows-offline",
    platform: "windows",
    bundles: ["nsis"],
    supportsUpdater: false,
    extraConfigs: ["src-tauri/tauri.windows.offline.conf.json"]
  }
};

const ARCH_ALIASES = {
  X64: "x86_64",
  x64: "x86_64",
  x86_64: "x86_64",
  AMD64: "x86_64",
  ia32: "i686",
  x86: "i686",
  i686: "i686",
  ARM64: "aarch64",
  arm64: "aarch64",
  aarch64: "aarch64",
  arm: "armv7",
  armv7: "armv7"
};

const OFFLINE_WINDOWS_MARKER = "-offline-webview2";
const OFFLINE_WINDOWS_SUFFIXES = [
  ".nsis.zip.sig",
  ".msi.zip.sig",
  ".exe.sig",
  ".msi.sig",
  ".nsis.zip",
  ".msi.zip",
  ".exe",
  ".msi"
];

export function getReleaseVariant(name) {
  const variant = RELEASE_VARIANTS[name];
  if (!variant) {
    throw new Error(`Unsupported release variant: ${name}`);
  }
  return variant;
}

export function parseBooleanFlag(value, defaultValue = false) {
  if (value === undefined || value === null || value === "") {
    return defaultValue;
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

  throw new Error(`Unsupported boolean flag value: ${value}`);
}

export function normalizeArch(value) {
  const normalized = ARCH_ALIASES[value] ?? ARCH_ALIASES[String(value)];
  if (!normalized) {
    throw new Error(`Unsupported architecture: ${value}`);
  }
  return normalized;
}

export function updaterPlatformKey(platform, arch) {
  return `${platform}-${arch}`;
}

export function releaseArtifactUploadName(variantName, releaseTag) {
  return `900project-${variantName}-${releaseTag}`;
}

export function releaseConfigsForVariant(variantName, signUpdater) {
  const variant = getReleaseVariant(variantName);
  const configs = [...variant.extraConfigs];

  if (signUpdater && variant.supportsUpdater) {
    configs.unshift("src-tauri/tauri.release-updater.conf.json");
  }

  return configs;
}

export function tauriBuildArgsForVariant(variantName, signUpdater) {
  const variant = getReleaseVariant(variantName);
  const args = ["build", "--ci", "--bundles", variant.bundles.join(",")];

  for (const config of releaseConfigsForVariant(variantName, signUpdater)) {
    args.push("--config", config);
  }

  return args;
}

export function isDirectRun(metaUrl) {
  if (!process.argv[1]) {
    return false;
  }

  return path.resolve(fileURLToPath(metaUrl)) === path.resolve(process.argv[1]);
}

export function toPosixPath(value) {
  return value.split(path.sep).join(path.posix.sep);
}

export async function ensureCleanDir(directoryPath) {
  await rm(directoryPath, { force: true, recursive: true });
  await mkdir(directoryPath, { recursive: true });
}

export async function ensureDir(directoryPath) {
  await mkdir(directoryPath, { recursive: true });
}

export async function listFilesRecursive(rootDirectory) {
  const entries = await readdir(rootDirectory, { withFileTypes: true });
  const files = [];

  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    const fullPath = path.join(rootDirectory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listFilesRecursive(fullPath)));
      continue;
    }

    if (entry.isFile()) {
      files.push(fullPath);
    }
  }

  return files;
}

export async function sha256ForFile(filePath) {
  const hash = createHash("sha256");
  hash.update(await readFile(filePath));
  return hash.digest("hex");
}

export async function copyFileWithMetadata(sourcePath, destinationPath) {
  await ensureDir(path.dirname(destinationPath));
  await copyFile(sourcePath, destinationPath);

  const sourceStats = await stat(sourcePath);
  const destinationStats = await stat(destinationPath);
  if ((destinationStats.mode & 0o777) !== (sourceStats.mode & 0o777)) {
    await chmod(destinationPath, sourceStats.mode & 0o777);
  }
}

export function renameVariantRelativePath(relativePath, variantName) {
  if (variantName !== "windows-offline") {
    return toPosixPath(relativePath);
  }

  const posixPath = toPosixPath(relativePath);
  const directoryName = path.posix.dirname(posixPath);
  const baseName = path.posix.basename(posixPath);
  const renamedBaseName = insertMarkerBeforeSuffix(baseName, OFFLINE_WINDOWS_MARKER, OFFLINE_WINDOWS_SUFFIXES);

  if (directoryName === ".") {
    return renamedBaseName;
  }

  return path.posix.join(directoryName, renamedBaseName);
}

function insertMarkerBeforeSuffix(baseName, marker, suffixes) {
  if (baseName.includes(marker)) {
    return baseName;
  }

  for (const suffix of suffixes) {
    if (baseName.endsWith(suffix)) {
      return `${baseName.slice(0, -suffix.length)}${marker}${suffix}`;
    }
  }

  const extensionIndex = baseName.indexOf(".");
  if (extensionIndex === -1) {
    return `${baseName}${marker}`;
  }

  return `${baseName.slice(0, extensionIndex)}${marker}${baseName.slice(extensionIndex)}`;
}

export function classifyReleaseFile(relativePath) {
  const normalizedPath = toPosixPath(relativePath);
  const fileName = path.posix.basename(normalizedPath);

  if (fileName.endsWith(".sig")) {
    return "signature";
  }
  if (fileName.endsWith(".app.tar.gz")) {
    return "updater";
  }
  if (fileName.endsWith(".AppImage.tar.gz")) {
    return "updater";
  }
  if (fileName.endsWith(".nsis.zip")) {
    return "updater";
  }
  if (fileName.endsWith(".msi.zip")) {
    return "updater";
  }
  if (fileName.endsWith(".AppImage")) {
    return "installer";
  }
  if (/\.(deb|dmg|exe|msi)$/i.test(fileName)) {
    return "installer";
  }

  return "auxiliary";
}

export function deriveUpdaterArtifacts(files, platform, arch) {
  const filesByRelativePath = new Map(files.map((file) => [file.relativePath, file]));
  const platformKey = updaterPlatformKey(platform, arch);

  return files
    .filter((file) => file.kind === "signature")
    .map((signatureFile) => {
      const payloadRelativePath = signatureFile.relativePath.slice(0, -4);
      const payloadFile = filesByRelativePath.get(payloadRelativePath);
      if (!payloadFile || !isPublishableKind(payloadFile.kind)) {
        return null;
      }

      return {
        platformKey,
        fileName: path.posix.basename(payloadFile.relativePath),
        relativePath: payloadRelativePath,
        signatureFileName: path.posix.basename(signatureFile.relativePath),
        signatureRelativePath: signatureFile.relativePath
      };
    })
    .filter(Boolean);
}

export function isPublishableKind(kind) {
  return kind === "installer" || kind === "signature" || kind === "updater";
}

export async function readJson(jsonPath) {
  return JSON.parse(await readFile(jsonPath, "utf8"));
}

export async function writeJson(jsonPath, value) {
  await ensureDir(path.dirname(jsonPath));
  await writeFile(jsonPath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export function buildReleaseDownloadUrl(assetBaseUrl, fileName) {
  return `${assetBaseUrl.replace(/\/$/, "")}/${encodeURIComponent(fileName)}`;
}
