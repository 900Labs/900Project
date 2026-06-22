#!/usr/bin/env node

import path from "node:path";
import { spawnSync } from "node:child_process";
import { parseArgs } from "node:util";

import { getReleaseVariant, isDirectRun, parseBooleanFlag, tauriBuildArgsForVariant } from "./release-artifacts.js";

export function buildVariant({ variantName, signUpdater }) {
  const variant = getReleaseVariant(variantName);

  if (signUpdater && variant.supportsUpdater && !process.env.TAURI_SIGNING_PRIVATE_KEY) {
    throw new Error(
      `Variant ${variantName} requires TAURI_SIGNING_PRIVATE_KEY when sign-updater is enabled`
    );
  }

  const tauriCliPath = path.resolve("node_modules/@tauri-apps/cli/tauri.js");
  const args = [tauriCliPath, ...tauriBuildArgsForVariant(variantName, signUpdater)];

  const result = spawnSync(process.execPath, args, {
    env: process.env,
    stdio: "inherit"
  });

  if (result.error) {
    throw result.error;
  }

  if (result.status !== 0) {
    throw new Error(`Tauri build failed for ${variantName} with exit code ${result.status}`);
  }
}

function parseCli() {
  const { values } = parseArgs({
    options: {
      variant: {
        type: "string"
      },
      "sign-updater": {
        type: "string",
        default: "false"
      }
    }
  });

  if (!values.variant) {
    throw new Error("--variant is required");
  }

  return {
    signUpdater: parseBooleanFlag(values["sign-updater"]),
    variantName: values.variant
  };
}

async function main() {
  buildVariant(parseCli());
}

if (isDirectRun(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
