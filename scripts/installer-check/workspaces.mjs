const origin = "http://127.0.0.1:9324";
const delay = (milliseconds) => new Promise(resolve => setTimeout(resolve, milliseconds));
let phase = "arguments";
let browser;
try {
  if (
    process.env.GITHUB_ACTIONS !== "true" || process.env.RUNNER_ENVIRONMENT !== "github-hosted" ||
    process.platform !== "win32"
  ) throw new Error();
  const { INSTALL_MODE: mode, NEW_VERSION: candidate, OLD_VERSION: previous } = process.env;
  const version = process.argv[2];
  const versionPattern = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/;
  const baseline = mode === "upgrade" && version === previous && previous !== "0.1.0";
  if (
    !["fresh", "upgrade", "legacy"].includes(mode) || !versionPattern.test(candidate) ||
    !versionPattern.test(version) || (version !== candidate && !baseline)
  ) throw new Error();
  phase = "webview2-cdp";
  const { chromium } = await import("@playwright/test");
  const deadline = Date.now() + 60_000;
  let ready = false;
  while (!ready && Date.now() < deadline) {
    try {
      const response = await fetch(`${origin}/json/version`, { signal: AbortSignal.timeout(2500) });
      ready = Boolean(response.ok && (await response.json()).webSocketDebuggerUrl);
    } catch {
      // The installed window may appear before WebView2 starts its CDP listener.
    }
    if (!ready) await delay(750);
  }
  if (!ready) throw new Error();
  browser = await chromium.connectOverCDP(origin, { timeout: 20_000 });
  phase = "installed-window";
  let page;
  for (let attempt = 0; attempt < 40 && !page; attempt++) {
    page = browser.contexts().flatMap((context) => context.pages()).find((candidate) =>
      /^https?:\/\/tauri\.localhost\//.test(candidate.url()));
    if (!page) await delay(500);
  }
  if (!page) throw new Error();
  await page.getByRole("heading", { name: "Open workspace", exact: true }).waitFor({ timeout: 20_000 });
  await page.waitForFunction(() => typeof window.__TAURI_INTERNALS__?.invoke === "function", undefined, { timeout: 20_000 });
  console.log("PASS: installed app rendered the Open workspace form");

  phase = "workspace-cases";
  const { runCases } = await import("./desktop-cases.mjs");
  const invoke = async (command, args = {}) => {
    const result = await page.evaluate(async ([name, data]) => {
      try {
        return { value: await window.__TAURI_INTERNALS__.invoke(name, data) };
      } catch (error) {
        const message = typeof error === "string" ? error : error?.message;
        return { error: message ?? "native command failed" };
      }
    }, [command, args]);
    if (result.error) throw new Error(result.error);
    return result.value;
  };
  await runCases(version, invoke);
} catch (error) {
  const safePhase = phase === "workspace-cases" && /^native-workspace-[a-z-]+$/.test(error?.message)
    ? error.message
    : phase;
  console.error(`FAIL: ${safePhase}`);
  process.exitCode = 1;
} finally {
  if (browser) {
    try {
      await browser.close();
    } catch {
      console.error("FAIL: webview2-disconnect");
      process.exitCode = 1;
    }
  }
}
