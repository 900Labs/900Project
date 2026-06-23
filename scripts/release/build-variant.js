#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import path from "node:path";
import process from "node:process";

import {
  getReleaseVariantPlan,
  parseBoolean,
  prepareReleaseBuildEnv
} from "./release-artifacts.js";

const variant = process.env.RELEASE_VARIANT || process.argv[2];
if (!variant) {
  console.error("RELEASE_VARIANT or a positional variant argument is required");
  process.exit(1);
}

const signUpdater = parseBoolean(process.env.SIGN_UPDATER, false);
const plan = getReleaseVariantPlan(variant, { signUpdater });
const prepared = prepareReleaseBuildEnv(plan, process.env);

const tauriBinary =
  process.platform === "win32"
    ? path.join("node_modules", ".bin", "tauri.cmd")
    : path.join(".", "node_modules", ".bin", "tauri");

const args = ["build", "--ci"];
for (const configFile of plan.configFiles) {
  args.push("--config", configFile);
}

let result;
try {
  result = spawnSync(tauriBinary, args, {
    stdio: "inherit",
    env: prepared.childEnv
  });
} finally {
  prepared.cleanup();
}

process.exit(result.status ?? 1);
