import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const PUBLIC_SAFE_ARTIFACT_LIMITS = Object.freeze({
  maxFiles: 512,
  maxFileBytes: 8 * 1024 * 1024,
  maxTotalBytes: 64 * 1024 * 1024
});
export const RELEASE_SOURCE_INVENTORY_LIMITS = Object.freeze({
  maxFiles: 512,
  maxFileBytes: 2 * 1024 * 1024 * 1024,
  maxTotalBytes: 8 * 1024 * 1024 * 1024
});

const UNSAFE_KEY_PATTERN =
  /(?:^|_)(?:authorization|cookie|credential|password|passphrase|private_key|secret|token|api_key)(?:$|_)/i;
const SECRET_CONTENT_PATTERNS = Object.freeze([
  /-----BEGIN (?:OPENSSH |RSA |EC |DSA )?PRIVATE KEY-----/,
  /\bgh[opsu]_[A-Za-z0-9_]{20,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/,
  /\bAKIA[A-Z0-9]{16}\b/,
  /\b(?:password|passphrase|private[_ -]?key|secret|access[_ -]?token|api[_ -]?key)\s*[:=]\s*["']?(?!redacted\b|none\b|null\b)[^\s,"'}]{4,}/i
]);
const ABSOLUTE_PATH_PATTERNS = Object.freeze([
  /(^|[\s([{"'])\/(?!\/)[^\s)>"']+/m,
  /(^|[\s([{"'])\/\/[^/\s][^\s)>"']+/m,
  /\bfile:\/\/[^\s)>"']+/im,
  /(^|[\s([{"'])[A-Za-z]:[\\/][^\s)>"']+/m,
  /(^|[\s([{"'])\\\\[^\\/\s)>"']+[\\/][^\s)>"']+/m,
  /(^|[\s([{"'])\\[^\\/\s)>"']+(?:[\\/][^\s)>"']+)+/m
]);
let activeInputDigests = null;

function normalizeSystemAlias(targetPath) {
  let absolute = path.resolve(targetPath);
  if (process.platform === "darwin") {
    if (absolute === "/var" || absolute.startsWith("/var/")) {
      absolute = path.join("/private/var", absolute.slice("/var".length));
    } else if (absolute === "/tmp" || absolute.startsWith("/tmp/")) {
      absolute = path.join("/private/tmp", absolute.slice("/tmp".length));
    }
  }
  return absolute;
}

export function pathIsWithinRoot(rootPath, targetPath) {
  const relative = path.relative(rootPath, targetPath);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== "..");
}

export function assertNoSymlinkComponents(targetPath, { allowMissing = false } = {}) {
  const absolute = normalizeSystemAlias(targetPath);
  const parsed = path.parse(absolute);
  const components = absolute.slice(parsed.root.length).split(path.sep).filter(Boolean);
  let current = parsed.root;
  for (const component of components) {
    current = path.join(current, component);
    try {
      if (fs.lstatSync(current).isSymbolicLink()) {
        throw new Error(`Public-safe artifact path contains a symlink: ${current}`);
      }
    } catch (error) {
      if (error?.code === "ENOENT" && allowMissing) {
        return absolute;
      }
      throw error;
    }
  }
  return absolute;
}

export function canonicalizePotentialPath(targetPath) {
  const missing = [];
  let cursor = normalizeSystemAlias(targetPath);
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

export function assertSafeInputPath(inputPath, { kind = "either" } = {}) {
  assertNoSymlinkComponents(inputPath);
  const canonical = fs.realpathSync(inputPath);
  const stats = fs.lstatSync(canonical);
  if (stats.isSymbolicLink()) {
    throw new Error(`Public-safe input must not be a symlink: ${inputPath}`);
  }
  if (kind === "file" && !stats.isFile()) {
    throw new Error(`Public-safe input must be a regular file: ${inputPath}`);
  }
  if (kind === "directory" && !stats.isDirectory()) {
    throw new Error(`Public-safe input must be a directory: ${inputPath}`);
  }
  if (kind === "either" && !stats.isFile() && !stats.isDirectory()) {
    throw new Error(`Public-safe input must be a regular file or directory: ${inputPath}`);
  }
  if (stats.isFile() && stats.nlink > 1) {
    throw new Error(`Public-safe input must not be hard-linked: ${inputPath}`);
  }
  return canonical;
}

function fileIdentity(stats) {
  return `${stats.dev}:${stats.ino}:${stats.size}:${stats.mtimeMs}:${stats.ctimeMs}:${stats.birthtimeMs}:${stats.nlink}`;
}

function stableFileIdentity(stats) {
  return `${stats.dev}:${stats.ino}:${stats.size}:${stats.mtimeMs}:${stats.birthtimeMs}:${stats.nlink}`;
}

function readSafeFileDescriptor(filePath, expectedIdentity = null) {
  const canonicalPath = assertSafeInputPath(filePath, { kind: "file" });
  const before = fs.lstatSync(canonicalPath);
  if (expectedIdentity && fileIdentity(before) !== expectedIdentity) {
    throw new Error(`Public-safe source identity changed before read: ${filePath}`);
  }
  const descriptor = fs.openSync(
    canonicalPath,
    fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0)
  );
  try {
    const opened = fs.fstatSync(descriptor);
    if (!opened.isFile() || opened.nlink > 1 || fileIdentity(opened) !== fileIdentity(before)) {
      throw new Error(`Public-safe source identity changed during read: ${filePath}`);
    }
    if (opened.size > PUBLIC_SAFE_ARTIFACT_LIMITS.maxFileBytes) {
      throw new Error(`Public-safe source file exceeds the size cap: ${filePath}`);
    }
    const contents = fs.readFileSync(descriptor);
    const after = fs.fstatSync(descriptor);
    if (fileIdentity(after) !== fileIdentity(opened)) {
      throw new Error(`Public-safe source identity changed while reading: ${filePath}`);
    }
    const expectedDigest = activeInputDigests?.get(canonicalPath);
    if (
      expectedDigest &&
      crypto.createHash("sha256").update(contents).digest("hex") !== expectedDigest
    ) {
      throw new Error(`Public-safe source content changed from the captured input: ${filePath}`);
    }
    return { canonicalPath, contents, identity: fileIdentity(opened), stats: opened };
  } finally {
    fs.closeSync(descriptor);
  }
}

export function readSafeFileBuffer(filePath) {
  return readSafeFileDescriptor(filePath).contents;
}

export function decodePublicSafeUtf8(contents, label = "public-safe artifact") {
  let decoded;
  try {
    decoded = new TextDecoder("utf-8", { fatal: true }).decode(contents);
  } catch {
    throw new Error(`${label} contains invalid UTF-8 or binary content`);
  }
  if (
    [...decoded].some((character) => {
      const codePoint = character.codePointAt(0);
      return (
        codePoint === 0x7f ||
        (codePoint <= 0x1f && codePoint !== 0x09 && codePoint !== 0x0a && codePoint !== 0x0d)
      );
    })
  ) {
    throw new Error(`${label} contains binary control characters`);
  }
  return decoded;
}

export function readSafeText(filePath) {
  return decodePublicSafeUtf8(readSafeFileBuffer(filePath), filePath);
}

export function readSafeJson(filePath) {
  return JSON.parse(readSafeText(filePath));
}

export function assertDistinctArtifactRoots(inputPaths, outputPath) {
  const canonicalOutput = canonicalizePotentialPath(outputPath);
  assertNoSymlinkComponents(path.dirname(outputPath), { allowMissing: true });
  assertNoSymlinkComponents(outputPath, { allowMissing: true });
  for (const inputPath of inputPaths.filter(Boolean)) {
    const canonicalInput = assertSafeInputPath(inputPath);
    if (
      pathIsWithinRoot(canonicalInput, canonicalOutput) ||
      pathIsWithinRoot(canonicalOutput, canonicalInput)
    ) {
      throw new Error(
        `Public-safe artifact input and output must not overlap: ${inputPath} and ${outputPath}`
      );
    }
  }
  return { output: canonicalOutput };
}

export function inspectSafeTree(
  rootPath,
  limits = PUBLIC_SAFE_ARTIFACT_LIMITS
) {
  const canonicalRoot = assertSafeInputPath(rootPath, { kind: "directory" });
  const files = [];
  let totalBytes = 0;
  const pending = [canonicalRoot];
  while (pending.length > 0) {
    const current = pending.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const absolutePath = path.join(current, entry.name);
      const stats = fs.lstatSync(absolutePath);
      if (stats.isSymbolicLink()) {
        throw new Error(`Public-safe artifact tree contains a symlink: ${absolutePath}`);
      }
      const canonicalPath = fs.realpathSync(absolutePath);
      if (!pathIsWithinRoot(canonicalRoot, canonicalPath) || canonicalPath === canonicalRoot) {
        throw new Error(`Public-safe artifact escapes its root: ${absolutePath}`);
      }
      if (stats.isDirectory()) {
        pending.push(absolutePath);
        continue;
      }
      if (!stats.isFile()) {
        throw new Error(`Public-safe artifact contains a non-regular file: ${absolutePath}`);
      }
      if (stats.nlink > 1) {
        throw new Error(`Public-safe artifact tree contains a hard link: ${absolutePath}`);
      }
      if (stats.size > limits.maxFileBytes) {
        throw new Error(`Public-safe artifact file exceeds the size cap: ${absolutePath}`);
      }
      totalBytes += stats.size;
      files.push({
        absolutePath,
        relativePath: path.relative(canonicalRoot, absolutePath),
        sizeBytes: stats.size,
        identity: fileIdentity(stats)
      });
      if (files.length > limits.maxFiles) {
        throw new Error(`Public-safe artifact exceeds the file-count cap of ${limits.maxFiles}`);
      }
      if (totalBytes > limits.maxTotalBytes) {
        throw new Error(`Public-safe artifact exceeds the total-size cap of ${limits.maxTotalBytes}`);
      }
    }
  }
  files.sort((left, right) => left.relativePath.localeCompare(right.relativePath));
  return { rootPath: canonicalRoot, files, totalBytes };
}

export function sha256File(filePath) {
  return crypto.createHash("sha256").update(readSafeFileBuffer(filePath)).digest("hex");
}

export function sha256LargeFile(filePath) {
  const canonicalPath = assertSafeInputPath(filePath, { kind: "file" });
  const before = fs.lstatSync(canonicalPath);
  if (before.size > RELEASE_SOURCE_INVENTORY_LIMITS.maxFileBytes) {
    throw new Error(`Release inventory file exceeds the size cap: ${filePath}`);
  }
  const descriptor = fs.openSync(
    canonicalPath,
    fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW ?? 0)
  );
  try {
    const opened = fs.fstatSync(descriptor);
    if (opened.nlink > 1 || fileIdentity(opened) !== fileIdentity(before)) {
      throw new Error(`Release inventory source identity changed: ${filePath}`);
    }
    const hash = crypto.createHash("sha256");
    const buffer = Buffer.allocUnsafe(1024 * 1024);
    let position = 0;
    while (position < opened.size) {
      const bytesRead = fs.readSync(
        descriptor,
        buffer,
        0,
        Math.min(buffer.length, opened.size - position),
        position
      );
      if (bytesRead === 0) {
        break;
      }
      hash.update(buffer.subarray(0, bytesRead));
      position += bytesRead;
    }
    if (position !== opened.size || fileIdentity(fs.fstatSync(descriptor)) !== fileIdentity(opened)) {
      throw new Error(`Release inventory source changed while hashing: ${filePath}`);
    }
    const digest = hash.digest("hex");
    const expectedDigest = activeInputDigests?.get(canonicalPath);
    if (expectedDigest && digest !== expectedDigest) {
      throw new Error(`Release inventory source content changed: ${filePath}`);
    }
    return digest;
  } finally {
    fs.closeSync(descriptor);
  }
}

export function copySafeFile(sourcePath, outputRoot, outputRelativePath, expectedIdentity = null) {
  const source = readSafeFileDescriptor(sourcePath, expectedIdentity);
  const outputPath = path.resolve(outputRoot, outputRelativePath);
  if (!pathIsWithinRoot(path.resolve(outputRoot), outputPath) || outputPath === path.resolve(outputRoot)) {
    throw new Error(`Public-safe output path escapes its root: ${outputRelativePath}`);
  }
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, source.contents, { flag: "wx", mode: 0o600 });
  return {
    outputPath,
    sizeBytes: source.stats.size,
    sha256: sha256File(outputPath)
  };
}

export function copySafeTree(sourceRoot, outputRoot, outputRelativePath = ".") {
  const inventory = inspectSafeTree(sourceRoot);
  for (const file of inventory.files) {
    copySafeFile(
      file.absolutePath,
      outputRoot,
      path.join(outputRelativePath, file.relativePath),
      file.identity
    );
  }
  return inventory;
}

function scanJsonKeys(value, location) {
  if (Array.isArray(value)) {
    value.forEach((entry, index) => scanJsonKeys(entry, `${location}[${index}]`));
    return;
  }
  if (!value || typeof value !== "object") {
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    const normalizedKey = key
      .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")
      .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
      .replace(/[^A-Za-z0-9]+/g, "_")
      .toLowerCase();
    if (
      UNSAFE_KEY_PATTERN.test(normalizedKey) ||
      ["__proto__", "constructor", "prototype"].includes(key)
    ) {
      throw new Error(`Public-safe artifact contains unsafe key ${location}.${key}`);
    }
    scanJsonKeys(child, `${location}.${key}`);
  }
}

function decodedScanVariants(value) {
  const variants = [value];
  for (let round = 0; round < 2; round += 1) {
    const decoded = variants.at(-1).replace(/%([0-9a-f]{2})/gi, (_, hex) =>
      String.fromCharCode(Number.parseInt(hex, 16))
    );
    if (decoded === variants.at(-1)) {
      break;
    }
    variants.push(decoded);
  }
  return variants;
}

function scanTextValue(value, label) {
  const variants = decodedScanVariants(value);
  if (
    variants.some((variant) =>
      ABSOLUTE_PATH_PATTERNS.some((pattern) => pattern.test(variant))
    )
  ) {
    throw new Error(`Public-safe artifact contains an absolute filesystem path: ${label}`);
  }
  for (const pattern of SECRET_CONTENT_PATTERNS) {
    if (variants.some((variant) => pattern.test(variant))) {
      throw new Error(`Public-safe artifact contains secret-like content: ${label}`);
    }
  }
}

function scanJsonStringValues(value, location) {
  if (typeof value === "string") {
    scanTextValue(value, location);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((entry, index) => scanJsonStringValues(entry, `${location}[${index}]`));
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      scanJsonStringValues(child, `${location}.${key}`);
    }
  }
}

export function scanPublicSafeTree(rootPath) {
  const inventory = inspectSafeTree(rootPath);
  for (const file of inventory.files) {
    const contents = decodePublicSafeUtf8(
      readSafeFileDescriptor(file.absolutePath, file.identity).contents,
      file.relativePath
    );
    scanTextValue(contents, file.relativePath);
    if (file.relativePath.toLowerCase().endsWith(".json")) {
      let parsed;
      try {
        parsed = JSON.parse(contents);
      } catch (error) {
        throw new Error(`Public-safe artifact contains invalid JSON at ${file.relativePath}: ${error.message}`);
      }
      scanJsonKeys(parsed, file.relativePath);
      scanJsonStringValues(parsed, file.relativePath);
    }
  }
  return inventory;
}

function replaceDirectoryAtomically(stagedDirectory, outputDirectory) {
  const backupDirectory = `${outputDirectory}.backup-${crypto.randomUUID()}`;
  const hadOutput = fs.existsSync(outputDirectory);
  try {
    if (hadOutput) {
      inspectSafeTree(outputDirectory);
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
  }
}

function directoryIdentity(directoryPath) {
  const stats = fs.lstatSync(directoryPath);
  if (!stats.isDirectory() || stats.isSymbolicLink()) {
    throw new Error(`Public-safe output parent must remain a real directory: ${directoryPath}`);
  }
  return `${stats.dev}:${stats.ino}`;
}

function captureInputIdentity(inputPath) {
  const canonical = assertSafeInputPath(inputPath);
  const stats = fs.lstatSync(canonical);
  if (stats.isFile()) {
    return {
      path: canonical,
      kind: "file",
      identity: fileIdentity(stats),
      stableIdentity: stableFileIdentity(stats),
      sha256: sha256LargeFile(canonical)
    };
  }
  const inventory = inspectSafeTree(canonical, RELEASE_SOURCE_INVENTORY_LIMITS);
  return {
    path: canonical,
    kind: "directory",
    identity: directoryIdentity(canonical),
    files: inventory.files.map((file) => {
      const fileStats = fs.lstatSync(file.absolutePath);
      return {
        absolutePath: file.absolutePath,
        relativePath: file.relativePath,
        identity: file.identity,
        stableIdentity: stableFileIdentity(fileStats),
        sha256: sha256LargeFile(file.absolutePath)
      };
    })
  };
}

function capturedInputDigestMap(inputIdentities) {
  const digests = new Map();
  for (const input of inputIdentities) {
    if (input.kind === "file") {
      digests.set(input.path, input.sha256);
      continue;
    }
    for (const file of input.files) {
      digests.set(file.absolutePath, file.sha256);
    }
  }
  return digests;
}

function inputIdentityMatches(before, after) {
  if (
    before?.path !== after?.path ||
    before?.kind !== after?.kind ||
    before?.stableIdentity !== after?.stableIdentity
  ) {
    return false;
  }
  if (before.kind === "file") {
    return before.sha256 === after.sha256;
  }
  if (before.identity !== after.identity) {
    return false;
  }
  if (before.files.length !== after.files.length) {
    return false;
  }
  return before.files.every((file, index) => {
    const current = after.files[index];
    return (
      file.relativePath === current?.relativePath &&
      file.stableIdentity === current.stableIdentity &&
      file.sha256 === current.sha256
    );
  });
}

export function buildAtomicPublicSafeArtifact({
  outputPath,
  inputPaths = [],
  build,
  scan = true
}) {
  const requestedOutputPath = path.resolve(outputPath);
  const { output } = assertDistinctArtifactRoots(inputPaths, outputPath);
  const inputIdentities = inputPaths.filter(Boolean).map(captureInputIdentity);
  fs.mkdirSync(path.dirname(output), { recursive: true });
  const outputParent = assertSafeInputPath(path.dirname(output), { kind: "directory" });
  const outputParentIdentity = directoryIdentity(outputParent);
  const temporaryPath = path.join(
    path.dirname(output),
    `.${path.basename(output)}.public-safe-${crypto.randomUUID()}`
  );
  fs.mkdirSync(temporaryPath, { recursive: false });
  try {
    const priorInputDigests = activeInputDigests;
    activeInputDigests = capturedInputDigestMap(inputIdentities);
    let result;
    try {
      result = build(temporaryPath);
    } finally {
      activeInputDigests = priorInputDigests;
    }
    if (scan) {
      scanPublicSafeTree(temporaryPath);
    } else {
      inspectSafeTree(temporaryPath);
    }
    const currentInputIdentities = inputPaths.filter(Boolean).map(captureInputIdentity);
    if (
      currentInputIdentities.length !== inputIdentities.length ||
      !inputIdentities.every((identity, index) =>
        inputIdentityMatches(identity, currentInputIdentities[index])
      )
    ) {
      const changedInput = currentInputIdentities.find(
        (identity, index) => !inputIdentityMatches(inputIdentities[index], identity)
      );
      throw new Error(
        `Public-safe input identity changed during artifact construction: ${changedInput?.path ?? "unknown input"}`
      );
    }
    assertNoSymlinkComponents(path.dirname(output));
    const currentOutputParent = fs.realpathSync(path.dirname(output));
    if (
      currentOutputParent !== outputParent ||
      directoryIdentity(currentOutputParent) !== outputParentIdentity ||
      canonicalizePotentialPath(output) !== output
    ) {
      throw new Error("Public-safe output parent identity changed before atomic replace");
    }
    replaceDirectoryAtomically(temporaryPath, output);
    return { result, outputPath: requestedOutputPath };
  } catch (error) {
    fs.rmSync(temporaryPath, { recursive: true, force: true });
    throw error;
  }
}
