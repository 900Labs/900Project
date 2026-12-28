// The native writer still enforces exclusive publication. A timestamp only
// suggests a fresh name, even if a clock stalls or moves back within a session.
let previous = 0;

export function nextOutputStamp() {
  previous = Math.max(Date.now(), previous + 1);
  return new Date(previous).toISOString().replace(/[-:.]/g, "");
}

export function datedOutputPath(path: string, stamp: string) {
  const extension = path.lastIndexOf(".");
  return path.slice(0, extension) + "-" + stamp + path.slice(extension);
}

export function freshOutputStamps() {
  const stamp = nextOutputStamp();
  return {
    pdf: stamp,
    csv: stamp,
    bundle: stamp,
    backup: stamp,
    support: stamp,
    handoff: stamp,
  };
}
