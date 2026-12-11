#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { pathToFileURL } from "node:url";

import {
  getReleaseVariantPlan,
  parseBoolean,
  prepareReleaseBuildEnv
} from "./release-artifacts.js";
import { verifyReleaseBuildIdentity } from "./native-bundle-identity.js";

export function resolveTauriBuildInvocation({
  variant,
  signUpdater,
  env = process.env,
  platform = process.platform
}) {
  if (!variant) {
    throw new Error("RELEASE_VARIANT or a positional variant argument is required");
  }

  const plan = getReleaseVariantPlan(variant, { signUpdater });
  const prepared = prepareReleaseBuildEnv(plan, env);

  const tauriBinary =
    platform === "win32"
    ? path.join("node_modules", ".bin", "tauri.cmd")
    : path.join(".", "node_modules", ".bin", "tauri");

  const args = ["build", "--ci"];
  for (const configFile of plan.configFiles) {
    args.push("--config", configFile);
  }

  return {
    plan,
    prepared,
    tauriBinary,
    args,
    spawnOptions: {
      stdio: "inherit",
      env: prepared.childEnv,
      // `.cmd` launch on Windows requires a shell-backed spawn path.
      shell: platform === "win32"
    }
  };
}

export function runBuildVariant({
  variant = process.env.RELEASE_VARIANT || process.argv[2],
  signUpdater = parseBoolean(process.env.SIGN_UPDATER, false),
  env = process.env,
  platform = process.platform,
  spawn = spawnSync
} = {}) {
  const invocation = resolveTauriBuildInvocation({
    variant,
    signUpdater,
    env,
    platform
  });

  let result;
  try {
    result = spawn(invocation.tauriBinary, invocation.args, invocation.spawnOptions);
  } finally {
    invocation.prepared.cleanup();
  }

  if (result.error) {
    throw result.error;
  }

  if (result.status === 0) {
    verifyReleaseBuildIdentity({
      platform: invocation.plan.platform,
      releaseDirectory: path.resolve("src-tauri", env.CARGO_TARGET_DIR || "target", "release")
    });
  }
  return result.status ?? 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exit(runBuildVariant());
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
