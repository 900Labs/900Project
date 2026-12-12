import { spawn } from "node:child_process";
import console from "node:console";
import process from "node:process";
import { setTimeout as delay } from "node:timers/promises";
import { runCases } from "./desktop-cases.mjs";

const [binary, version] = process.argv.slice(2);
const { INSTALL_MODE: mode, NEW_VERSION: newVersion, OLD_VERSION: oldVersion } = process.env;
if (
  !binary || !version ||
  !["fresh", "upgrade", "legacy"].includes(mode) ||
  (version !== newVersion && !(mode === "upgrade" && version === oldVersion))
) {
  console.error("Desktop test failed during configuration");
  process.exit(1);
}

const driver = spawn("WebKitWebDriver", ["--port=4653"], {
  stdio: "ignore",
  env: { ...process.env, TAURI_WEBVIEW_AUTOMATION: "true" },
});
let failed = false;
driver.on("error", () => { failed = true; });
let phase = "driver startup";
let endpoint;
async function api(method, route, data) {
  const response = await globalThis.fetch("http://127.0.0.1:4653" + route, {
    method,
    headers: {"content-type": "application/json"},
    signal: globalThis.AbortSignal.timeout(60000),
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok || result.value?.error) throw new Error("WebDriver command failed");
  return result.value;
}
async function waitFor(probe) {
  for (let attempt = 0; attempt < 75; attempt++) {
    if (failed || driver.exitCode !== null) throw new Error("Driver unavailable");
    try { if (await probe()) return; } catch {
      // The automation endpoint may still be starting.
    }
    await delay(400);
  }
  throw new Error("Timed out");
}

try {
  await waitFor(async () => (await api("GET", "/status")).ready);
  phase = "installed app WebDriver session";
  const { sessionId } = await api("POST", "/session", {
    capabilities: { alwaysMatch: { "webkitgtk:browserOptions": { binary, args: [] } } },
  });
  if (!sessionId) throw new Error("Missing session");
  endpoint = "/session/" + encodeURIComponent(sessionId);
  phase = "desktop workspace form";
  await waitFor(() => api("POST", endpoint + "/execute/sync", {
    script: 'return !!window.__TAURI_INTERNALS__ && !!document.body && document.body.innerText.includes("Open workspace")',
    args: [],
  }));
  console.log("PASS: installed app rendered the workspace form");
  const invoke = async (command, args = {}) => {
    const result = await api("POST", endpoint + "/execute/async", {
      script: [
        "const [name, data, done] = arguments;",
        "window.__TAURI_INTERNALS__.invoke(name, data).then(",
        "  value => done({ok:true, value: value ?? null}),",
        "  error => done({ok:false, message: typeof error === 'string' ? error : error?.message})",
        ");",
      ].join("\n"),
      args: [command, args],
    });
    if (!result?.ok) throw new Error(result?.message ?? "Desktop command rejected");
    return result.value;
  };
  phase = "workspace tests";
  await runCases(version, invoke);
} catch (error) {
  console.error("Desktop test failed during " + phase);
  if (phase === "workspace tests" && /^native-workspace-[a-z-]+$/.test(error.message)) {
    console.error(error.message);
  }
  process.exitCode = 1;
} finally {
  if (endpoint) await api("DELETE", endpoint).catch(() => {});
  if (driver.exitCode === null) driver.kill();
}
