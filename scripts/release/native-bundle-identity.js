#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

export const EXPECTED_MAIN_BINARY = "nine-hundred-project";
const REQUIRED_DESKTOP_COMMANDS = ["workspace_create", "workspace_open", "app_lock_unlock"];
const MAINTENANCE_CLI_USAGE = "usage: cargo run --manifest-path src-tauri/Cargo.toml --bin ";

function verifyDesktopExecutable(executablePath) {
  if (!fs.lstatSync(executablePath).isFile()) {
    throw new Error(`Desktop executable is not a regular file: ${executablePath}`);
  }

  // Tauri dispatches on these command names even in optimized, stripped builds.
  const executable = fs.readFileSync(executablePath);
  if (executable.includes(MAINTENANCE_CLI_USAGE)) {
    throw new Error(`Desktop executable contains a maintenance CLI usage banner: ${executablePath}`);
  }
  const missingCommands = REQUIRED_DESKTOP_COMMANDS.filter((command) => !executable.includes(command));
  if (missingCommands.length > 0) {
    throw new Error(
      `Desktop executable is missing Tauri commands ${missingCommands.join(", ")}: ${executablePath}`
    );
  }
}

function decodeXmlText(value) {
  return value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&");
}

export function readBundleExecutable(infoPlistPath) {
  const plist = fs.readFileSync(infoPlistPath, "utf8");
  const match = plist.match(
    /<key>\s*CFBundleExecutable\s*<\/key>\s*<string>([^<]+)<\/string>/
  );
  if (!match) {
    throw new Error(`macOS bundle Info.plist has no CFBundleExecutable: ${infoPlistPath}`);
  }
  return decodeXmlText(match[1].trim());
}

export function verifyNativeBundleIdentity({
  bundleRoot = "src-tauri/target/release/bundle",
  expectedMainBinary = EXPECTED_MAIN_BINARY
} = {}) {
  const resolvedBundleRoot = path.resolve(bundleRoot);
  const candidateDirectories = [
    resolvedBundleRoot,
    path.join(resolvedBundleRoot, "macos")
  ].filter((directory, index, values) => {
    return values.indexOf(directory) === index && fs.existsSync(directory);
  });
  const appBundles = candidateDirectories
    .flatMap((directory) =>
      fs
        .readdirSync(directory, { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && entry.name.endsWith(".app"))
        .map((entry) => path.join(directory, entry.name))
    )
    .sort();
  if (appBundles.length === 0) {
    return { status: "not-present", expectedMainBinary, appBundle: null };
  }
  if (appBundles.length !== 1) {
    throw new Error(`expected one macOS app bundle, found ${appBundles.length}`);
  }

  const appBundle = appBundles[0];
  const infoPlistPath = path.join(appBundle, "Contents", "Info.plist");
  const bundleExecutable = readBundleExecutable(infoPlistPath);
  if (bundleExecutable !== expectedMainBinary) {
    throw new Error(
      `macOS bundle executable must be ${expectedMainBinary}; received ${bundleExecutable}`
    );
  }

  const executablePath = path.join(
    appBundle,
    "Contents",
    "MacOS",
    expectedMainBinary
  );
  verifyDesktopExecutable(executablePath);

  return {
    status: "ok",
    expectedMainBinary,
    bundleExecutable,
    appBundle,
    executablePath
  };
}

export function verifyReleaseBuildIdentity({ platform, releaseDirectory }) {
  if (platform === "macos") {
    const bundleRoot = path.join(releaseDirectory, "bundle");
    const result = verifyNativeBundleIdentity({ bundleRoot });
    if (result.status !== "ok") {
      throw new Error(`Release build is missing the macOS app bundle: ${bundleRoot}`);
    }
    return;
  }

  const extension = platform === "windows" ? ".exe" : "";
  verifyDesktopExecutable(path.join(releaseDirectory, `${EXPECTED_MAIN_BINARY}${extension}`));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = verifyNativeBundleIdentity({ bundleRoot: process.argv[2] });
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
