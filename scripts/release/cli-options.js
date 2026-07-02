import process from "node:process";

import { parseBoolean } from "./release-artifacts.js";

export function readOption(name, fallback, argv = process.argv) {
  const equalsPrefix = `--${name}=`;
  for (const argument of argv.slice(2)) {
    if (argument.startsWith(equalsPrefix)) {
      return argument.slice(equalsPrefix.length);
    }
  }

  const flag = `--${name}`;
  const index = argv.indexOf(flag);
  if (index >= 0 && argv[index + 1]) {
    return argv[index + 1];
  }

  return fallback;
}

export function readBooleanOption(name, fallback = false, argv = process.argv) {
  return parseBoolean(readOption(name, fallback, argv), fallback);
}
