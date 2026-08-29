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
  const equalsPrefix = `--${name}=`;
  for (const argument of argv.slice(2)) {
    if (argument.startsWith(equalsPrefix)) {
      return parseBoolean(argument.slice(equalsPrefix.length), fallback);
    }
  }

  const flag = `--${name}`;
  const index = argv.indexOf(flag);
  if (index >= 0) {
    const next = argv[index + 1];
    if (next !== undefined && !next.startsWith("-")) {
      return parseBoolean(next, fallback);
    }

    return true;
  }

  return parseBoolean(fallback, fallback);
}
