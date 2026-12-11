#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import { resolveTauriBuildInvocation } from "./build-variant.js";
import {
  getReleaseVariantPlan,
  resolveUpdaterBuildEnv
} from "./release-artifacts.js";
import {
  collectWorkflowNodeScripts,
  collectWorkflowStepsFromYaml
} from "./workflow-yaml.js";

const ALLOWED_CAPABILITY_PERMISSIONS = Object.freeze(["core:default", "dialog:default"]);
const ALLOWED_CAPABILITY_IDENTIFIERS = Object.freeze(["default"]);
const ALLOWED_FRONTEND_PLUGIN_PACKAGES = Object.freeze(["@tauri-apps/plugin-dialog"]);
const ALLOWED_CARGO_PLUGIN_PACKAGES = Object.freeze([
  "tauri-plugin-dialog",
  "tauri-plugin-updater"
]);
const APPLE_SECRET_ENV_KEYS = Object.freeze([
  "APPLE_CERTIFICATE",
  "APPLE_CERTIFICATE_PASSWORD",
  "APPLE_ID",
  "APPLE_PASSWORD",
  "APPLE_TEAM_ID",
  "APPLE_API_KEY",
  "APPLE_API_ISSUER",
  "APPLE_API_KEY_CONTENT"
]);
const APPLE_WORKFLOW_ENV_KEYS = Object.freeze([
  ...APPLE_SECRET_ENV_KEYS,
  "APPLE_API_KEY_PATH",
  "APPLE_SIGNING_IDENTITY",
  "APPLE_PROVIDER_SHORT_NAME"
]);
const UPDATER_SIGNING_SECRET_ENV_KEYS = Object.freeze([
  "TAURI_SIGNING_PRIVATE_KEY",
  "TAURI_SIGNING_PRIVATE_KEY_PASSWORD"
]);
const UPDATER_RUNTIME_ENV_KEYS = Object.freeze([
  "NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY",
  "NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS"
]);
const UPDATER_BUILD_ENV_KEYS = Object.freeze([
  ...UPDATER_SIGNING_SECRET_ENV_KEYS,
  ...UPDATER_RUNTIME_ENV_KEYS
]);
const FORBIDDEN_PLUGIN_PACKAGES = Object.freeze([
  "@tauri-apps/plugin-cli",
  "@tauri-apps/plugin-fs",
  "@tauri-apps/plugin-opener",
  "@tauri-apps/plugin-process",
  "@tauri-apps/plugin-shell",
  "@tauri-apps/plugin-store"
]);
const FORBIDDEN_CARGO_PLUGINS = Object.freeze([
  "tauri-plugin-cli",
  "tauri-plugin-fs",
  "tauri-plugin-opener",
  "tauri-plugin-process",
  "tauri-plugin-shell",
  "tauri-plugin-store"
]);
const FORBIDDEN_PERMISSION_PREFIXES = Object.freeze([
  "cli:",
  "fs:",
  "opener:",
  "process:",
  "shell:"
]);
const REQUIRED_RUNTIME_PLUGIN_MARKERS = Object.freeze([
  {
    label: "dialog plugin init",
    marker: ".plugin(tauri_plugin_dialog::init())"
  },
  {
    label: "updater plugin init",
    marker: ".plugin(tauri_plugin_updater::Builder::new().build())"
  }
]);
const FORBIDDEN_RUNTIME_PLUGIN_MARKERS = Object.freeze([
  "tauri_plugin_cli",
  "tauri_plugin_fs",
  "tauri_plugin_opener",
  "tauri_plugin_process",
  "tauri_plugin_shell",
  "tauri_plugin_store"
]);
const REQUIRED_WORKFLOW_STEPS = Object.freeze({
  standard: "Build standard desktop bundles",
  updater: "Build updater-enabled desktop bundles",
  offline: "Build offline Windows desktop bundles",
  notarized: "Build notarized macOS desktop bundles",
  notarizedUpdater: "Build notarized macOS updater-enabled desktop bundles",
  preparePublishedAssets: "Prepare and verify published release assets",
  uploadPublishedAssets: "Upload verified release assets"
});
const REQUIRED_WORKFLOW_IF_CONDITIONS = Object.freeze({
  standard:
    "${{ (matrix.variant == 'linux' && !inputs.sign_updater) || ((matrix.variant == 'macos' || matrix.variant == 'macos-intel') && !inputs.notarize_macos && !inputs.sign_updater) || (matrix.variant == 'windows-online' && !inputs.sign_updater) }}",
  updater:
    "${{ inputs.sign_updater && (matrix.variant == 'linux' || ((matrix.variant == 'macos' || matrix.variant == 'macos-intel') && !inputs.notarize_macos) || matrix.variant == 'windows-online') }}",
  offline: "${{ matrix.variant == 'windows-offline' }}",
  notarized:
    "${{ (matrix.variant == 'macos' || matrix.variant == 'macos-intel') && inputs.notarize_macos && !inputs.sign_updater }}",
  notarizedUpdater:
    "${{ (matrix.variant == 'macos' || matrix.variant == 'macos-intel') && inputs.notarize_macos && inputs.sign_updater }}"
});
const APPLE_API_KEY_CONTENT_FIXTURE =
  "-----BEGIN PRIVATE KEY-----\nfixture\n-----END PRIVATE KEY-----\n";
const REQUIRED_PRODUCTION_CSP = Object.freeze({
  "default-src": ["'self'"],
  "script-src": ["'self'"],
  "connect-src": ["'self'", "ipc:", "http://ipc.localhost"],
  "img-src": ["'self'", "asset:", "http://asset.localhost", "blob:", "data:"],
  "frame-src": ["data:"],
  "style-src": ["'self'", "'unsafe-inline'"],
  "object-src": ["'none'"],
  "base-uri": ["'none'"],
  "form-action": ["'none'"],
  "frame-ancestors": ["'none'"]
});
const REQUIRED_DEVELOPMENT_CSP = Object.freeze({
  ...REQUIRED_PRODUCTION_CSP,
  "connect-src": [
    ...REQUIRED_PRODUCTION_CSP["connect-src"],
    "http://localhost:1420",
    "ws://localhost:1420"
  ]
});
const CHECKED_FILES = Object.freeze([
  ".github/workflows/release.yml",
  "package.json",
  "scripts/release/build-variant.js",
  "scripts/release/release-artifacts.js",
  "scripts/release/release-publish-assets.js",
  "scripts/release/stage-release-artifacts.js",
  "src-tauri/Cargo.toml",
  "src-tauri/capabilities/default.json",
  "src-tauri/src/lib.rs",
  "src-tauri/tauri.conf.json",
  "src-tauri/tauri.release-updater.conf.json",
  "src-tauri/tauri.windows.offline.conf.json"
]);

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function readText(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

function uniqueSorted(values) {
  return [...new Set(values)].sort();
}

function stableJson(value) {
  return JSON.stringify(value);
}

function fail(message) {
  throw new Error(message);
}

function ensure(condition, message) {
  if (!condition) {
    fail(message);
  }
}

function expectThrows(run, matcher, message) {
  try {
    run();
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    if (matcher.test(text)) {
      return text;
    }
    fail(`${message}; received: ${text}`);
  }

  fail(message);
}

function withInvocation(invocation, callback) {
  try {
    return callback(invocation);
  } finally {
    invocation.prepared.cleanup();
  }
}

function collectManifestDependencies(manifest, prefix) {
  return uniqueSorted(
    Object.keys({
      ...manifest.dependencies,
      ...manifest.devDependencies
    }).filter((key) => key.startsWith(prefix))
  );
}

function collectCargoPluginDependencies(manifestText) {
  return uniqueSorted(
    [...manifestText.matchAll(/^\s*(tauri-plugin-[a-z0-9-]+)\s*=/gim)].map(
      (match) => match[1]
    )
  );
}

function cargoSections(manifestText, header) {
  return manifestText.split(/(?=^[\t ]*\[)/m).filter((section) => {
    return section.split("\n", 1)[0].split("#", 1)[0].trim() === header;
  });
}

function assertEnvValue(step, key, expectedValue) {
  if ((step.env[key] ?? "") !== expectedValue) {
    fail(`Workflow step "${step.name}" must set ${key} to ${expectedValue}`);
  }
}

function assertIfCondition(step, expectedValue) {
  if ((step.ifCondition ?? "") !== expectedValue) {
    fail(`Workflow step "${step.name}" must keep if: ${expectedValue}`);
  }
}

function assertNoEnvKeys(step, keys) {
  const present = keys.filter((key) => key in step.env);
  if (present.length > 0) {
    fail(`Workflow step "${step.name}" exposes unexpected env keys: ${present.join(", ")}`);
  }
}

function assertEnvKeysPresent(env, keys, label) {
  const missing = keys.filter((key) => env[key] === undefined);
  if (missing.length > 0) {
    fail(`${label} is missing expected env keys: ${missing.join(", ")}`);
  }
}

function assertEnvKeysAbsent(env, keys, label) {
  const present = keys.filter((key) => env[key] !== undefined);
  if (present.length > 0) {
    fail(`${label} leaked unexpected env keys: ${present.join(", ")}`);
  }
}

export function loadReleaseBoundaryInputs({ repoRoot = process.cwd() } = {}) {
  return {
    repoRoot,
    packageManifest: readJson(path.join(repoRoot, "package.json")),
    cargoManifestText: readText(path.join(repoRoot, "src-tauri", "Cargo.toml")),
    defaultCapability: readJson(
      path.join(repoRoot, "src-tauri", "capabilities", "default.json")
    ),
    tauriConfig: readJson(path.join(repoRoot, "src-tauri", "tauri.conf.json")),
    releaseUpdaterConfig: readJson(
      path.join(repoRoot, "src-tauri", "tauri.release-updater.conf.json")
    ),
    windowsOfflineConfig: readJson(
      path.join(repoRoot, "src-tauri", "tauri.windows.offline.conf.json")
    ),
    workflowText: readText(path.join(repoRoot, ".github", "workflows", "release.yml")),
    runtimeLibText: readText(path.join(repoRoot, "src-tauri", "src", "lib.rs"))
  };
}

export function parseWorkflowSteps(workflowText) {
  return collectWorkflowStepsFromYaml(workflowText);
}

function getStepByName(steps, name) {
  const step = steps.find((candidate) => candidate.name === name);
  if (!step) {
    fail(`Release workflow is missing the "${name}" step`);
  }
  return step;
}

function repoScriptFileExists(repoRoot, scriptPath) {
  try {
    return fs.statSync(path.join(repoRoot, scriptPath)).isFile();
  } catch {
    return false;
  }
}

export function collectWorkflowNodeScriptReferences(workflowText) {
  return collectWorkflowNodeScripts(workflowText);
}

export function verifyWorkflowScriptPaths(inputs) {
  const scriptReferences = collectWorkflowNodeScriptReferences(inputs.workflowText).filter(
    (reference) => reference.scriptPath.startsWith("scripts/")
  );
  const missingScripts = scriptReferences.filter(
    (reference) => !repoScriptFileExists(inputs.repoRoot, reference.scriptPath)
  );

  if (missingScripts.length > 0) {
    fail(
      `Release workflow references missing script paths: ${missingScripts
        .map(
          (reference) =>
            `${reference.scriptPath} in ${reference.jobId}/${reference.stepName || "unnamed step"} command line ${reference.commandLine}`
        )
        .join(", ")}`
    );
  }

  return {
    workflowPath: ".github/workflows/release.yml",
    scriptReferences: scriptReferences.map((reference) => reference.scriptPath)
  };
}

export function verifyCapabilityScope(inputs) {
  const permissions = uniqueSorted(inputs.defaultCapability.permissions ?? []);
  const configuredCapabilities = uniqueSorted(
    inputs.tauriConfig?.app?.security?.capabilities ?? []
  );
  const frontendPluginPackages = collectManifestDependencies(
    inputs.packageManifest,
    "@tauri-apps/plugin-"
  );
  const cargoPluginPackages = collectCargoPluginDependencies(inputs.cargoManifestText);

  ensure(
    inputs.defaultCapability.identifier === "default",
    `Default Tauri capability identifier changed to ${inputs.defaultCapability.identifier}`
  );

  if (stableJson(permissions) !== stableJson(ALLOWED_CAPABILITY_PERMISSIONS)) {
    fail(
      `Default Tauri capability permissions changed to ${permissions.join(", ")}; expected ${ALLOWED_CAPABILITY_PERMISSIONS.join(", ")}`
    );
  }

  if (
    permissions.some((permission) =>
      FORBIDDEN_PERMISSION_PREFIXES.some((prefix) => permission.startsWith(prefix))
    )
  ) {
    fail("Default Tauri capability permissions now include a forbidden generic surface");
  }

  if (stableJson(configuredCapabilities) !== stableJson(ALLOWED_CAPABILITY_IDENTIFIERS)) {
    fail(
      `tauri.conf.json app.security.capabilities changed to ${configuredCapabilities.join(", ")}`
    );
  }

  if (
    stableJson(frontendPluginPackages) !== stableJson(ALLOWED_FRONTEND_PLUGIN_PACKAGES)
  ) {
    fail(
      `package.json Tauri frontend plugins changed to ${frontendPluginPackages.join(", ")}; expected ${ALLOWED_FRONTEND_PLUGIN_PACKAGES.join(", ")}`
    );
  }

  if (stableJson(cargoPluginPackages) !== stableJson(ALLOWED_CARGO_PLUGIN_PACKAGES)) {
    fail(
      `src-tauri/Cargo.toml Tauri plugins changed to ${cargoPluginPackages.join(", ")}; expected ${ALLOWED_CARGO_PLUGIN_PACKAGES.join(", ")}`
    );
  }

  for (const requirement of REQUIRED_RUNTIME_PLUGIN_MARKERS) {
    if (!inputs.runtimeLibText.includes(requirement.marker)) {
      fail(`src-tauri/src/lib.rs no longer contains the required ${requirement.label}`);
    }
  }

  for (const marker of FORBIDDEN_RUNTIME_PLUGIN_MARKERS) {
    if (inputs.runtimeLibText.includes(marker)) {
      fail(`src-tauri/src/lib.rs now includes forbidden plugin surface ${marker}`);
    }
  }

  return {
    defaultCapabilityIdentifier: inputs.defaultCapability.identifier,
    permissions,
    configuredCapabilities,
    frontendPluginPackages,
    cargoPluginPackages,
    runtimePluginMarkers: REQUIRED_RUNTIME_PLUGIN_MARKERS.map(
      (requirement) => requirement.label
    )
  };
}

export function verifyMainBinarySelection(inputs) {
  const [packageSection = ""] = cargoSections(inputs.cargoManifestText, "[package]");
  const cargoPackageName = packageSection.match(/^[\t ]*name\s*=\s*"([^"]+)"/m)?.[1];
  ensure(cargoPackageName, "src-tauri/Cargo.toml must declare a [package] name");
  const configuredMainBinary = inputs.tauriConfig?.mainBinaryName;
  ensure(
    configuredMainBinary === cargoPackageName,
    `tauri.conf.json mainBinaryName must be ${cargoPackageName}; received ${configuredMainBinary ?? "unset"}`
  );
  const cargoDefaultRun = packageSection.match(/^[\t ]*default-run\s*=\s*"([^"]+)"/m)?.[1];
  ensure(
    cargoDefaultRun === cargoPackageName,
    `src-tauri/Cargo.toml [package] default-run must be ${cargoPackageName}; received ${cargoDefaultRun ?? "unset"}`
  );
  const desktopBin = cargoSections(inputs.cargoManifestText, "[[bin]]").find((section) => {
    return section.match(/^[\t ]*name\s*=\s*"([^"]+)"/m)?.[1] === cargoPackageName;
  });
  ensure(
    desktopBin && !/^[\t ]*path\s*=/m.test(desktopBin),
    `src-tauri/Cargo.toml must declare [[bin]] ${cargoPackageName} with the implicit src/main.rs path`
  );

  const mainSourcePath = path.join(inputs.repoRoot, "src-tauri", "src", "main.rs");
  ensure(
    fs.existsSync(mainSourcePath),
    "src-tauri/src/main.rs must exist for the configured desktop binary"
  );
  const auxiliaryBinDirectory = path.join(
    inputs.repoRoot,
    "src-tauri",
    "src",
    "bin"
  );
  const auxiliaryBinaries = fs.existsSync(auxiliaryBinDirectory)
    ? fs
        .readdirSync(auxiliaryBinDirectory, { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith(".rs"))
        .map((entry) => entry.name.slice(0, -3))
        .sort()
    : [];
  ensure(
    !auxiliaryBinaries.includes(configuredMainBinary),
    `Tauri main binary must not target an auxiliary CLI: ${configuredMainBinary}`
  );

  return {
    cargoPackageName,
    configuredMainBinary,
    auxiliaryBinaries
  };
}

function parseCsp(value, label) {
  ensure(typeof value === "string" && value.trim().length > 0, `${label} must be explicit`);
  const directives = new Map();
  for (const segment of value.split(";").map((entry) => entry.trim()).filter(Boolean)) {
    const [name, ...sources] = segment.split(/\s+/);
    ensure(!directives.has(name), `${label} contains duplicate ${name}`);
    directives.set(name, sources);
  }
  return directives;
}

export function verifyProductionCsp(inputs) {
  const csp = inputs.tauriConfig?.app?.security?.csp;
  const directives = parseCsp(csp, "Production Tauri CSP");
  ensure(!csp.includes("*"), "Production Tauri CSP must not contain wildcards");
  ensure(!csp.includes("'unsafe-eval'"), "Production Tauri CSP must not allow unsafe-eval");
  ensure(
    stableJson([...directives.keys()].sort()) ===
      stableJson(Object.keys(REQUIRED_PRODUCTION_CSP).sort()),
    "Production Tauri CSP directive set changed"
  );
  for (const [directive, expectedSources] of Object.entries(REQUIRED_PRODUCTION_CSP)) {
    ensure(
      stableJson([...(directives.get(directive) ?? [])].sort()) ===
        stableJson([...expectedSources].sort()),
      `Production Tauri CSP ${directive} sources changed`
    );
  }
  const devCsp = inputs.tauriConfig?.app?.security?.devCsp;
  const devDirectives = parseCsp(devCsp, "Development Tauri CSP");
  ensure(!devCsp.includes("*"), "Development Tauri CSP must not contain wildcards");
  ensure(!devCsp.includes("'unsafe-eval'"), "Development Tauri CSP must not allow unsafe-eval");
  ensure(
    stableJson([...devDirectives.keys()].sort()) ===
      stableJson(Object.keys(REQUIRED_DEVELOPMENT_CSP).sort()),
    "Development Tauri CSP directive set changed"
  );
  for (const [directive, expectedSources] of Object.entries(REQUIRED_DEVELOPMENT_CSP)) {
    ensure(
      stableJson([...(devDirectives.get(directive) ?? [])].sort()) ===
        stableJson([...expectedSources].sort()),
      `Development Tauri CSP ${directive} sources changed`
    );
  }
  return {
    productionDirectives: [...directives.keys()].sort(),
    developmentConnectSources: [...(devDirectives.get("connect-src") ?? [])].sort()
  };
}

export function verifyUpdaterGating(inputs) {
  if (inputs.releaseUpdaterConfig?.bundle?.createUpdaterArtifacts !== true) {
    fail("tauri.release-updater.conf.json must keep bundle.createUpdaterArtifacts=true");
  }

  if (
    inputs.windowsOfflineConfig?.bundle?.windows?.webviewInstallMode?.type !==
    "offlineInstaller"
  ) {
    fail("tauri.windows.offline.conf.json must keep the offlineInstaller WebView2 mode");
  }

  const unsignedLinuxPlan = getReleaseVariantPlan("linux", { signUpdater: false });
  const signedLinuxPlan = getReleaseVariantPlan("linux", { signUpdater: true });
  const signedOnlineWindowsPlan = getReleaseVariantPlan("windows-online", {
    signUpdater: true
  });
  const signedOfflinePlan = getReleaseVariantPlan("windows-offline", { signUpdater: true });

  const strippedUnsignedEnv = resolveUpdaterBuildEnv(unsignedLinuxPlan, {
    TAURI_SIGNING_PRIVATE_KEY: "private-key",
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "password",
    NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY: "public-key",
    NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS: "https://updates.example.com/latest.json"
  });
  const strippedOfflineEnv = resolveUpdaterBuildEnv(signedOfflinePlan, {
    TAURI_SIGNING_PRIVATE_KEY: "private-key",
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "password",
    NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY: "public-key",
    NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS: "https://updates.example.com/latest.json"
  });

  if (
    signedLinuxPlan.includeUpdaterArtifacts !== true ||
    signedOnlineWindowsPlan.includeUpdaterArtifacts !== true
  ) {
    fail("updater-enabled Linux and Windows online plans must keep updater artifacts enabled");
  }

  if (unsignedLinuxPlan.includeUpdaterArtifacts !== false) {
    fail("unsigned Linux plan must remain updater-disabled");
  }

  if (signedOfflinePlan.includeUpdaterArtifacts !== false) {
    fail("windows-offline must remain updater-disabled even in signed release plans");
  }

  if (
    stableJson(signedOfflinePlan.configFiles) !==
    stableJson(["src-tauri/tauri.windows.offline.conf.json"])
  ) {
    fail("windows-offline release plan must only load the offline WebView2 config");
  }

  assertEnvKeysAbsent(
    strippedUnsignedEnv,
    UPDATER_BUILD_ENV_KEYS,
    "resolveUpdaterBuildEnv unsigned Linux child env"
  );
  assertEnvKeysAbsent(
    strippedOfflineEnv,
    UPDATER_BUILD_ENV_KEYS,
    "resolveUpdaterBuildEnv windows-offline child env"
  );

  const unsignedLinuxInvocation = resolveTauriBuildInvocation({
    variant: "linux",
    signUpdater: false,
    env: {
      TAURI_SIGNING_PRIVATE_KEY: "private-key",
      TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "password",
      NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY: "public-key",
      NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS: "https://updates.example.com/latest.json"
    },
    platform: "linux"
  });
  const signedLinuxInvocation = resolveTauriBuildInvocation({
    variant: "linux",
    signUpdater: true,
    env: {
      TAURI_SIGNING_PRIVATE_KEY: "private-key",
      TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "password",
      NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY: "public-key",
      GITHUB_REPOSITORY: "900Labs/900Project"
    },
    platform: "linux"
  });
  const signedOfflineInvocation = resolveTauriBuildInvocation({
    variant: "windows-offline",
    signUpdater: true,
    env: {
      TAURI_SIGNING_PRIVATE_KEY: "private-key",
      TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "password",
      NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY: "public-key",
      NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS: "https://updates.example.com/latest.json"
    },
    platform: "win32"
  });
  const signedMacosIntelInvocation = resolveTauriBuildInvocation({
    variant: "macos-intel",
    signUpdater: true,
    env: {
      TAURI_SIGNING_PRIVATE_KEY: "private-key",
      TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "private-password",
      NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY: "public-key",
      GITHUB_REPOSITORY: "900Labs/900Project"
    },
    platform: "darwin"
  });

  try {
    withInvocation(unsignedLinuxInvocation, (invocation) => {
      ensure(
        !invocation.args.includes("src-tauri/tauri.release-updater.conf.json"),
        "unsigned Linux build invocation must not load the updater config file"
      );
      assertEnvKeysAbsent(
        invocation.spawnOptions.env,
        UPDATER_BUILD_ENV_KEYS,
        "unsigned Linux Tauri invocation env"
      );
    });

    withInvocation(signedLinuxInvocation, (invocation) => {
      ensure(
        invocation.args.includes("src-tauri/tauri.release-updater.conf.json"),
        "signed Linux build invocation must load the updater config file"
      );
      assertEnvKeysPresent(
        invocation.spawnOptions.env,
        UPDATER_BUILD_ENV_KEYS,
        "signed Linux Tauri invocation env"
      );
      ensure(
        invocation.spawnOptions.env.NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS ===
          "https://github.com/900Labs/900Project/releases/latest/download/latest.json",
        "signed Linux build invocation must derive the default latest.json endpoint"
      );
    });

    withInvocation(signedOfflineInvocation, (invocation) => {
      ensure(
        !invocation.args.includes("src-tauri/tauri.release-updater.conf.json"),
        "windows-offline build invocation must not load the updater config file"
      );
      ensure(
        invocation.args.includes("src-tauri/tauri.windows.offline.conf.json"),
        "windows-offline build invocation must keep the offline WebView2 config"
      );
      assertEnvKeysAbsent(
        invocation.spawnOptions.env,
        UPDATER_BUILD_ENV_KEYS,
        "windows-offline Tauri invocation env"
      );
    });
    withInvocation(signedMacosIntelInvocation, (invocation) => {
      ensure(
        invocation.args.includes("src-tauri/tauri.release-updater.conf.json"),
        "signed macos-intel build invocation must load the updater config file"
      );
      assertEnvKeysPresent(
        invocation.spawnOptions.env,
        UPDATER_BUILD_ENV_KEYS,
        "signed macos-intel Tauri invocation env"
      );
      ensure(
        invocation.spawnOptions.env.NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS ===
          "https://github.com/900Labs/900Project/releases/latest/download/latest.json",
        "signed macos-intel build invocation must derive the default latest.json endpoint"
      );
    });
  } finally {
    unsignedLinuxInvocation.prepared.cleanup();
    signedLinuxInvocation.prepared.cleanup();
    signedOfflineInvocation.prepared.cleanup();
    signedMacosIntelInvocation.prepared.cleanup();
  }

  expectThrows(
    () =>
      resolveTauriBuildInvocation({
        variant: "linux",
        signUpdater: true,
        env: {
          TAURI_SIGNING_PRIVATE_KEY: "private-key",
          NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY: "public-key"
        },
        platform: "linux"
      }),
    /GITHUB_REPOSITORY|NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS/,
    "signed updater builds must fail when neither explicit endpoints nor GITHUB_REPOSITORY is provided"
  );

  return {
    updaterEnabledVariants: ["linux", "macos", "macos-intel", "windows-online"],
    updaterDisabledVariants: ["windows-offline"],
    invocationChecks: [
      "unsigned-linux-strips-updater-env",
      "signed-linux-loads-updater-config",
      "signed-macos-intel-loads-updater-config",
      "signed-misconfigured-no-endpoints-fails",
      "windows-offline-strips-updater-env"
    ]
  };
}

export function verifyWorkflowSecretScope(inputs) {
  const steps = parseWorkflowSteps(inputs.workflowText);
  const standardStep = getStepByName(steps, REQUIRED_WORKFLOW_STEPS.standard);
  const updaterStep = getStepByName(steps, REQUIRED_WORKFLOW_STEPS.updater);
  const offlineStep = getStepByName(steps, REQUIRED_WORKFLOW_STEPS.offline);
  const notarizedStep = getStepByName(steps, REQUIRED_WORKFLOW_STEPS.notarized);
  const notarizedUpdaterStep = getStepByName(
    steps,
    REQUIRED_WORKFLOW_STEPS.notarizedUpdater
  );
  const preparePublishedAssetsStep = getStepByName(
    steps,
    REQUIRED_WORKFLOW_STEPS.preparePublishedAssets
  );
  const uploadPublishedAssetsStep = getStepByName(
    steps,
    REQUIRED_WORKFLOW_STEPS.uploadPublishedAssets
  );

  assertEnvValue(standardStep, "SIGN_UPDATER", "false");
  assertEnvValue(updaterStep, "SIGN_UPDATER", "true");
  assertEnvValue(offlineStep, "SIGN_UPDATER", "false");
  assertEnvValue(notarizedStep, "SIGN_UPDATER", "false");
  assertEnvValue(notarizedUpdaterStep, "SIGN_UPDATER", "true");
  assertIfCondition(standardStep, REQUIRED_WORKFLOW_IF_CONDITIONS.standard);
  assertIfCondition(updaterStep, REQUIRED_WORKFLOW_IF_CONDITIONS.updater);
  assertIfCondition(offlineStep, REQUIRED_WORKFLOW_IF_CONDITIONS.offline);
  assertIfCondition(notarizedStep, REQUIRED_WORKFLOW_IF_CONDITIONS.notarized);
  assertIfCondition(
    notarizedUpdaterStep,
    REQUIRED_WORKFLOW_IF_CONDITIONS.notarizedUpdater
  );
  assertEnvValue(standardStep, "NOTARIZE_MACOS", "false");
  assertEnvValue(updaterStep, "NOTARIZE_MACOS", "false");
  assertEnvValue(offlineStep, "NOTARIZE_MACOS", "false");
  assertEnvValue(notarizedStep, "NOTARIZE_MACOS", "true");
  assertEnvValue(notarizedUpdaterStep, "NOTARIZE_MACOS", "true");

  assertNoEnvKeys(standardStep, [...APPLE_WORKFLOW_ENV_KEYS, ...UPDATER_BUILD_ENV_KEYS]);
  assertNoEnvKeys(offlineStep, [...APPLE_WORKFLOW_ENV_KEYS, ...UPDATER_BUILD_ENV_KEYS]);
  assertNoEnvKeys(updaterStep, APPLE_WORKFLOW_ENV_KEYS);
  assertNoEnvKeys(notarizedStep, UPDATER_BUILD_ENV_KEYS);
  assertNoEnvKeys(preparePublishedAssetsStep, ["GH_TOKEN"]);

  assertEnvKeysPresent(
    updaterStep.env,
    [
      ...UPDATER_SIGNING_SECRET_ENV_KEYS,
      "NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY"
    ],
    `workflow step "${updaterStep.name}"`
  );
  assertEnvKeysPresent(
    notarizedUpdaterStep.env,
    [
      ...UPDATER_SIGNING_SECRET_ENV_KEYS,
      "NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY",
      ...APPLE_SECRET_ENV_KEYS
    ],
    `workflow step "${notarizedUpdaterStep.name}"`
  );
  assertEnvKeysPresent(
    notarizedStep.env,
    APPLE_SECRET_ENV_KEYS,
    `workflow step "${notarizedStep.name}"`
  );
  assertEnvKeysPresent(
    uploadPublishedAssetsStep.env,
    ["GH_TOKEN"],
    `workflow step "${uploadPublishedAssetsStep.name}"`
  );

  for (const step of steps) {
    const permittedSecretKeys = new Set(
      step.name === REQUIRED_WORKFLOW_STEPS.updater
        ? UPDATER_SIGNING_SECRET_ENV_KEYS
        : step.name === REQUIRED_WORKFLOW_STEPS.notarized
          ? APPLE_SECRET_ENV_KEYS
          : step.name === REQUIRED_WORKFLOW_STEPS.notarizedUpdater
            ? [...APPLE_SECRET_ENV_KEYS, ...UPDATER_SIGNING_SECRET_ENV_KEYS]
            : []
    );
    const unexpectedSecretExpressions = Object.entries(step.env)
      .filter(([, value]) => /\$\{\{\s*secrets(?:\.|\s*\[)/i.test(value))
      .map(([key]) => key)
      .filter((key) => !permittedSecretKeys.has(key));
    if (unexpectedSecretExpressions.length > 0) {
      fail(
        `Workflow step "${step.name || `${step.jobId}#${step.stepIndex}`}" exposes unexpected secret expressions through: ${unexpectedSecretExpressions.join(", ")}`
      );
    }
    const hasAppleSecret = APPLE_WORKFLOW_ENV_KEYS.some((key) => key in step.env);
    if (
      hasAppleSecret &&
      step.name !== REQUIRED_WORKFLOW_STEPS.notarized &&
      step.name !== REQUIRED_WORKFLOW_STEPS.notarizedUpdater
    ) {
      fail(`Apple signing env leaked into unrelated workflow step "${step.name}"`);
    }

    const hasUpdaterBuildEnv = UPDATER_BUILD_ENV_KEYS.some((key) => key in step.env);
    if (
      hasUpdaterBuildEnv &&
      step.name !== REQUIRED_WORKFLOW_STEPS.updater &&
        step.name !== REQUIRED_WORKFLOW_STEPS.notarizedUpdater
    ) {
      fail(`Updater signing/runtime env leaked into unrelated workflow step "${step.name}"`);
    }

    const githubTokenKeys = Object.entries(step.env)
      .filter(([, value]) =>
        /\$\{\{\s*github(?:\.token|\s*\[\s*["']token["']\s*\])\s*\}\}/i.test(value)
      )
      .map(([key]) => key);
    if (
      (step.env.GH_TOKEN || githubTokenKeys.length > 0) &&
      step.name !== REQUIRED_WORKFLOW_STEPS.uploadPublishedAssets
    ) {
      fail(`GitHub release token leaked into unrelated workflow step "${step.name}"`);
    }
  }

  return {
    stepCount: steps.length,
    workflowSecretSteps: {
      apple: [REQUIRED_WORKFLOW_STEPS.notarized, REQUIRED_WORKFLOW_STEPS.notarizedUpdater],
      updater: [REQUIRED_WORKFLOW_STEPS.updater, REQUIRED_WORKFLOW_STEPS.notarizedUpdater],
      releasePublishToken: [REQUIRED_WORKFLOW_STEPS.uploadPublishedAssets]
    }
  };
}

export function verifyChildBuildEnvScope() {
  const standardInvocation = resolveTauriBuildInvocation({
    variant: "linux",
    signUpdater: false,
    env: {
      NOTARIZE_MACOS: "true",
      APPLE_CERTIFICATE: "certificate",
      APPLE_CERTIFICATE_PASSWORD: "password",
      APPLE_ID: "maintainer@example.com",
      APPLE_PASSWORD: "app-password",
      APPLE_TEAM_ID: "TEAM123",
      TAURI_SIGNING_PRIVATE_KEY: "private-key",
      TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "private-password",
      NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY: "public-key",
      NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS: "https://updates.example.com/latest.json"
    },
    platform: "linux"
  });
  const updaterInvocation = resolveTauriBuildInvocation({
    variant: "windows-online",
    signUpdater: true,
    env: {
      TAURI_SIGNING_PRIVATE_KEY: "private-key",
      TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "private-password",
      NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY: "public-key",
      NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS: "https://updates.example.com/latest.json"
    },
    platform: "win32"
  });
  const offlineInvocation = resolveTauriBuildInvocation({
    variant: "windows-offline",
    signUpdater: true,
    env: {
      TAURI_SIGNING_PRIVATE_KEY: "private-key",
      TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "private-password",
      NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY: "public-key",
      NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS: "https://updates.example.com/latest.json"
    },
    platform: "win32"
  });
  const notarizedInvocation = resolveTauriBuildInvocation({
    variant: "macos",
    signUpdater: false,
    env: {
      NOTARIZE_MACOS: "true",
      APPLE_CERTIFICATE: "certificate",
      APPLE_CERTIFICATE_PASSWORD: "password",
      APPLE_API_KEY: "ABC123XYZ",
      APPLE_API_ISSUER: "issuer-id",
      APPLE_API_KEY_CONTENT: APPLE_API_KEY_CONTENT_FIXTURE,
      APPLE_SIGNING_IDENTITY: "Developer ID Application: 900 Labs",
      APPLE_PROVIDER_SHORT_NAME: "NINELABS",
      TAURI_SIGNING_PRIVATE_KEY: "private-key",
      TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "private-password",
      NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY: "public-key",
      NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS: "https://updates.example.com/latest.json"
    },
    platform: "darwin"
  });
  const notarizedUpdaterInvocation = resolveTauriBuildInvocation({
    variant: "macos",
    signUpdater: true,
    env: {
      NOTARIZE_MACOS: "true",
      APPLE_CERTIFICATE: "certificate",
      APPLE_CERTIFICATE_PASSWORD: "password",
      APPLE_API_KEY: "ABC123XYZ",
      APPLE_API_ISSUER: "issuer-id",
      APPLE_API_KEY_CONTENT: APPLE_API_KEY_CONTENT_FIXTURE,
      APPLE_SIGNING_IDENTITY: "Developer ID Application: 900 Labs",
      APPLE_PROVIDER_SHORT_NAME: "NINELABS",
      TAURI_SIGNING_PRIVATE_KEY: "private-key",
      TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "private-password",
      NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY: "public-key",
      NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS: "https://updates.example.com/latest.json"
    },
    platform: "darwin"
  });
  const notarizedIntelInvocation = resolveTauriBuildInvocation({
    variant: "macos-intel",
    signUpdater: false,
    env: {
      NOTARIZE_MACOS: "true",
      APPLE_CERTIFICATE: "certificate",
      APPLE_CERTIFICATE_PASSWORD: "password",
      APPLE_API_KEY: "ABC123XYZ",
      APPLE_API_ISSUER: "issuer-id",
      APPLE_API_KEY_CONTENT: APPLE_API_KEY_CONTENT_FIXTURE,
      APPLE_SIGNING_IDENTITY: "Developer ID Application: 900 Labs",
      APPLE_PROVIDER_SHORT_NAME: "NINELABS",
      TAURI_SIGNING_PRIVATE_KEY: "private-key",
      TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "private-password",
      NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY: "public-key",
      NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS: "https://updates.example.com/latest.json"
    },
    platform: "darwin"
  });
  const notarizedIntelUpdaterInvocation = resolveTauriBuildInvocation({
    variant: "macos-intel",
    signUpdater: true,
    env: {
      NOTARIZE_MACOS: "true",
      APPLE_CERTIFICATE: "certificate",
      APPLE_CERTIFICATE_PASSWORD: "password",
      APPLE_API_KEY: "ABC123XYZ",
      APPLE_API_ISSUER: "issuer-id",
      APPLE_API_KEY_CONTENT: APPLE_API_KEY_CONTENT_FIXTURE,
      APPLE_SIGNING_IDENTITY: "Developer ID Application: 900 Labs",
      APPLE_PROVIDER_SHORT_NAME: "NINELABS",
      TAURI_SIGNING_PRIVATE_KEY: "private-key",
      TAURI_SIGNING_PRIVATE_KEY_PASSWORD: "private-password",
      NINE_HUNDRED_PROJECT_UPDATER_PUBLIC_KEY: "public-key",
      NINE_HUNDRED_PROJECT_UPDATER_ENDPOINTS: "https://updates.example.com/latest.json"
    },
    platform: "darwin"
  });
  let notarizedKeyPath;
  let notarizedUpdaterKeyPath;
  let notarizedIntelKeyPath;
  let notarizedIntelUpdaterKeyPath;

  try {
    withInvocation(standardInvocation, (invocation) => {
      assertEnvKeysAbsent(
        invocation.spawnOptions.env,
        [...APPLE_SECRET_ENV_KEYS, ...UPDATER_BUILD_ENV_KEYS],
        "standard Linux child build env"
      );
    });

    withInvocation(updaterInvocation, (invocation) => {
      assertEnvKeysPresent(
        invocation.spawnOptions.env,
        UPDATER_BUILD_ENV_KEYS,
        "updater-enabled Windows child build env"
      );
      assertEnvKeysAbsent(
        invocation.spawnOptions.env,
        APPLE_SECRET_ENV_KEYS,
        "updater-enabled Windows child build env"
      );
    });

    withInvocation(offlineInvocation, (invocation) => {
      assertEnvKeysAbsent(
        invocation.spawnOptions.env,
        [...APPLE_SECRET_ENV_KEYS, ...UPDATER_BUILD_ENV_KEYS],
        "offline Windows child build env"
      );
    });

    withInvocation(notarizedInvocation, (invocation) => {
      assertEnvKeysPresent(
        invocation.spawnOptions.env,
        [
          "APPLE_CERTIFICATE",
          "APPLE_CERTIFICATE_PASSWORD",
          "APPLE_API_KEY",
          "APPLE_API_ISSUER",
          "APPLE_API_KEY_PATH",
          "APPLE_SIGNING_IDENTITY",
          "APPLE_PROVIDER_SHORT_NAME"
        ],
        "notarized macOS child build env"
      );
      assertEnvKeysAbsent(
        invocation.spawnOptions.env,
        [...UPDATER_BUILD_ENV_KEYS, "APPLE_API_KEY_CONTENT"],
        "notarized macOS child build env"
      );
      notarizedKeyPath = invocation.spawnOptions.env.APPLE_API_KEY_PATH;
      ensure(notarizedKeyPath, "notarized macOS child build must materialize APPLE_API_KEY_PATH");
      ensure(
        fs.existsSync(notarizedKeyPath),
        "notarized macOS child build APPLE_API_KEY_PATH must exist before cleanup"
      );
      ensure(
        fs.readFileSync(notarizedKeyPath, "utf8") === APPLE_API_KEY_CONTENT_FIXTURE,
        "notarized macOS child build APPLE_API_KEY_PATH must contain the provided API key content"
      );
    });

    withInvocation(notarizedUpdaterInvocation, (invocation) => {
      assertEnvKeysPresent(
        invocation.spawnOptions.env,
        [
          ...UPDATER_BUILD_ENV_KEYS,
          "APPLE_CERTIFICATE",
          "APPLE_CERTIFICATE_PASSWORD",
          "APPLE_API_KEY",
          "APPLE_API_ISSUER",
          "APPLE_API_KEY_PATH",
          "APPLE_SIGNING_IDENTITY",
          "APPLE_PROVIDER_SHORT_NAME"
        ],
        "notarized updater macOS child build env"
      );
      assertEnvKeysAbsent(
        invocation.spawnOptions.env,
        ["APPLE_API_KEY_CONTENT"],
        "notarized updater macOS child build env"
      );
      notarizedUpdaterKeyPath = invocation.spawnOptions.env.APPLE_API_KEY_PATH;
      ensure(
        notarizedUpdaterKeyPath,
        "notarized updater macOS child build must materialize APPLE_API_KEY_PATH"
      );
      ensure(
        fs.existsSync(notarizedUpdaterKeyPath),
        "notarized updater macOS child build APPLE_API_KEY_PATH must exist before cleanup"
      );
      ensure(
        fs.readFileSync(notarizedUpdaterKeyPath, "utf8") === APPLE_API_KEY_CONTENT_FIXTURE,
        "notarized updater macOS child build APPLE_API_KEY_PATH must contain the provided API key content"
      );
    });

    withInvocation(notarizedIntelInvocation, (invocation) => {
      assertEnvKeysPresent(
        invocation.spawnOptions.env,
        [
          "APPLE_CERTIFICATE",
          "APPLE_CERTIFICATE_PASSWORD",
          "APPLE_API_KEY",
          "APPLE_API_ISSUER",
          "APPLE_API_KEY_PATH",
          "APPLE_SIGNING_IDENTITY",
          "APPLE_PROVIDER_SHORT_NAME"
        ],
        "notarized Intel macOS child build env"
      );
      assertEnvKeysAbsent(
        invocation.spawnOptions.env,
        [...UPDATER_BUILD_ENV_KEYS, "APPLE_API_KEY_CONTENT"],
        "notarized Intel macOS child build env"
      );
      notarizedIntelKeyPath = invocation.spawnOptions.env.APPLE_API_KEY_PATH;
      ensure(
        notarizedIntelKeyPath,
        "notarized Intel macOS child build must materialize APPLE_API_KEY_PATH"
      );
      ensure(
        fs.existsSync(notarizedIntelKeyPath),
        "notarized Intel macOS child build APPLE_API_KEY_PATH must exist before cleanup"
      );
      ensure(
        fs.readFileSync(notarizedIntelKeyPath, "utf8") === APPLE_API_KEY_CONTENT_FIXTURE,
        "notarized Intel macOS child build APPLE_API_KEY_PATH must contain the provided API key content"
      );
    });

    withInvocation(notarizedIntelUpdaterInvocation, (invocation) => {
      assertEnvKeysPresent(
        invocation.spawnOptions.env,
        [
          ...UPDATER_BUILD_ENV_KEYS,
          "APPLE_CERTIFICATE",
          "APPLE_CERTIFICATE_PASSWORD",
          "APPLE_API_KEY",
          "APPLE_API_ISSUER",
          "APPLE_API_KEY_PATH",
          "APPLE_SIGNING_IDENTITY",
          "APPLE_PROVIDER_SHORT_NAME"
        ],
        "notarized updater Intel macOS child build env"
      );
      assertEnvKeysAbsent(
        invocation.spawnOptions.env,
        ["APPLE_API_KEY_CONTENT"],
        "notarized updater Intel macOS child build env"
      );
      notarizedIntelUpdaterKeyPath = invocation.spawnOptions.env.APPLE_API_KEY_PATH;
      ensure(
        notarizedIntelUpdaterKeyPath,
        "notarized updater Intel macOS child build must materialize APPLE_API_KEY_PATH"
      );
      ensure(
        fs.existsSync(notarizedIntelUpdaterKeyPath),
        "notarized updater Intel macOS child build APPLE_API_KEY_PATH must exist before cleanup"
      );
      ensure(
        fs.readFileSync(notarizedIntelUpdaterKeyPath, "utf8") === APPLE_API_KEY_CONTENT_FIXTURE,
        "notarized updater Intel macOS child build APPLE_API_KEY_PATH must contain the provided API key content"
      );
    });
  } finally {
    standardInvocation.prepared.cleanup();
    updaterInvocation.prepared.cleanup();
    offlineInvocation.prepared.cleanup();
    notarizedInvocation.prepared.cleanup();
    notarizedUpdaterInvocation.prepared.cleanup();
    notarizedIntelInvocation.prepared.cleanup();
    notarizedIntelUpdaterInvocation.prepared.cleanup();
  }

  if (notarizedKeyPath && fs.existsSync(path.dirname(notarizedKeyPath))) {
    fail("notarized macOS child build temp API key directory survived cleanup");
  }

  if (notarizedUpdaterKeyPath && fs.existsSync(path.dirname(notarizedUpdaterKeyPath))) {
    fail("notarized updater macOS child build temp API key directory survived cleanup");
  }
  if (notarizedIntelKeyPath && fs.existsSync(path.dirname(notarizedIntelKeyPath))) {
    fail("notarized Intel macOS child build temp API key directory survived cleanup");
  }
  if (
    notarizedIntelUpdaterKeyPath &&
    fs.existsSync(path.dirname(notarizedIntelUpdaterKeyPath))
  ) {
    fail("notarized updater Intel macOS child build temp API key directory survived cleanup");
  }

  return {
    scenarios: [
      "standard-linux",
      "updater-enabled-windows-online",
      "windows-offline",
      "notarized-macos",
      "notarized-updater-macos",
      "notarized-macos-intel",
      "notarized-updater-macos-intel"
    ],
    updaterBuildEnvKeys: UPDATER_BUILD_ENV_KEYS,
    appleSecretEnvKeys: APPLE_SECRET_ENV_KEYS,
    appleWorkflowEnvKeys: APPLE_WORKFLOW_ENV_KEYS
  };
}

export function verifyNoGenericTauriPluginSurfaces(inputs) {
  const packageDependencies = {
    ...inputs.packageManifest.dependencies,
    ...inputs.packageManifest.devDependencies
  };

  const presentPackages = FORBIDDEN_PLUGIN_PACKAGES.filter(
    (packageName) => packageDependencies[packageName]
  );
  if (presentPackages.length > 0) {
    fail(
      `package.json now includes forbidden generic Tauri plugin packages: ${presentPackages.join(", ")}`
    );
  }

  const presentCargoPlugins = FORBIDDEN_CARGO_PLUGINS.filter((packageName) =>
    inputs.cargoManifestText.includes(packageName)
  );
  if (presentCargoPlugins.length > 0) {
    fail(
      `src-tauri/Cargo.toml now includes forbidden generic Tauri plugins: ${presentCargoPlugins.join(", ")}`
    );
  }

  if (
    FORBIDDEN_RUNTIME_PLUGIN_MARKERS.some((marker) => inputs.runtimeLibText.includes(marker))
  ) {
    fail("src-tauri/src/lib.rs now initializes a forbidden generic Tauri plugin");
  }

  return {
    npmPluginsChecked: FORBIDDEN_PLUGIN_PACKAGES,
    cargoPluginsChecked: FORBIDDEN_CARGO_PLUGINS,
    forbiddenRuntimePluginMarkers: FORBIDDEN_RUNTIME_PLUGIN_MARKERS
  };
}

export function verifyReleaseBoundaryRegressions({
  repoRoot = process.cwd(),
  inputs = loadReleaseBoundaryInputs({ repoRoot })
} = {}) {
  const verifiers = [
    ["tauri-capability-scope", () => verifyCapabilityScope(inputs)],
    ["tauri-main-binary-selection", () => verifyMainBinarySelection(inputs)],
    ["production-csp", () => verifyProductionCsp(inputs)],
    ["updater-gating", () => verifyUpdaterGating(inputs)],
    ["workflow-script-paths", () => verifyWorkflowScriptPaths(inputs)],
    ["workflow-secret-scope", () => verifyWorkflowSecretScope(inputs)],
    ["child-build-env-scope", () => verifyChildBuildEnvScope()],
    [
      "no-generic-tauri-plugin-surfaces",
      () => verifyNoGenericTauriPluginSurfaces(inputs)
    ]
  ];
  const checks = [];

  for (const [id, verifier] of verifiers) {
    try {
      checks.push({
        id,
        status: "ok",
        detail: verifier()
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      checks.push({
        id,
        status: "failed",
        message
      });
    }
  }

  const status = checks.some((check) => check.status === "failed") ? "failed" : "ok";

  return {
    status,
    checkedFiles: CHECKED_FILES,
    checks
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = verifyReleaseBoundaryRegressions();
  console.log(JSON.stringify(result, null, 2));
  if (result.status !== "ok") {
    process.exit(1);
  }
}
