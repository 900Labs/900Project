#!/usr/bin/env node

import path from "node:path";
import { readFile, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";

import { ensureDir, isDirectRun, readJson } from "./release-artifacts.js";

export async function buildStaticUpdaterJson({ inputPath, notes, outputPath, pubDate }) {
  const absoluteInputPath = path.resolve(inputPath);
  const absoluteOutputPath = path.resolve(outputPath);
  const releaseIndex = await readJson(absoluteInputPath);
  const releaseRoot = path.dirname(absoluteInputPath);
  const platforms = {};

  for (const updater of releaseIndex.updaters) {
    if (platforms[updater.platformKey]) {
      throw new Error(`Duplicate updater platform key: ${updater.platformKey}`);
    }

    const signaturePath = path.join(releaseRoot, updater.signatureRelativePath);
    const signature = (await readFile(signaturePath, "utf8")).trim();

    platforms[updater.platformKey] = {
      signature,
      url: updater.url
    };
  }

  if (!Object.keys(platforms).length) {
    throw new Error("No updater entries were available to build latest.json");
  }

  const latestJson = {
    notes,
    platforms,
    pub_date: pubDate,
    version: releaseIndex.version
  };

  await ensureDir(path.dirname(absoluteOutputPath));
  await writeFile(absoluteOutputPath, `${JSON.stringify(latestJson, null, 2)}\n`, "utf8");
  return latestJson;
}

function parseCli() {
  const { values } = parseArgs({
    options: {
      input: {
        type: "string"
      },
      notes: {
        type: "string",
        default: ""
      },
      output: {
        type: "string"
      },
      "pub-date": {
        type: "string",
        default: new Date().toISOString()
      }
    }
  });

  if (!values.input) {
    throw new Error("--input is required");
  }
  if (!values.output) {
    throw new Error("--output is required");
  }

  return values;
}

async function main() {
  const args = parseCli();
  await buildStaticUpdaterJson({
    inputPath: args.input,
    notes: args.notes,
    outputPath: args.output,
    pubDate: args["pub-date"]
  });
}

if (isDirectRun(import.meta.url)) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
