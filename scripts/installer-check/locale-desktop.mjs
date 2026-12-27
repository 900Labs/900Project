import { execFile, spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, readdir, realpath, rm, stat } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const linux = process.platform === "linux";
const locales = [
  ["en", "Create workspace", "Open workspace", "Choose an existing workspace file"],
  ["fr", "Créer un espace de travail", "Ouvrir un espace de travail", "Choisir un fichier d’espace de travail existant"],
  ["es", "Crear espacio de trabajo", "Abrir espacio de trabajo", "Elegir un archivo de espacio de trabajo existente"],
  ["ar", "إنشاء مساحة عمل", "فتح مساحة عمل", "اختر ملف مساحة عمل موجودا"],
  ["sw", "Unda eneo la kazi", "Fungua eneo la kazi", "Chagua faili iliyopo ya eneo la kazi"],
  ["hi", "कार्यक्षेत्र बनाएँ", "कार्यक्षेत्र खोलें", "कार्यक्षेत्र की मौजूदा फ़ाइल चुनें"],
];
const x11Keys = { Tab: "Tab", "Shift+Tab": "shift+Tab", Enter: "Return", Space: "space" };
const cleanup = [];
let phase = "configuration (Windows GitHub-hosted runner or Linux X11 and D-Bus)";

async function waitFor(probe, timeout = 15_000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const result = await probe();
    if (result) return result;
    await delay(250);
  }
  throw new Error("Timed out");
}

async function reserveLoopbackPort() {
  const server = createServer();
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolve);
    });
    return server.address().port;
  } finally {
    if (server.listening) await new Promise(resolve => server.close(resolve));
  }
}

function launch(executable, args, options) {
  const child = spawn(executable, args, { stdio: "ignore", ...options });
  let failed = false;
  child.on("error", () => { failed = true; });
  return {
    child,
    requireLive() {
      if (failed || !child.pid || child.exitCode !== null || child.signalCode !== null) {
        throw new Error("Desktop process unavailable");
      }
    },
  };
}

async function json(url, options = {}, timeout = 5000) {
  const response = await fetch(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) throw new Error("Automation HTTP request failed");
  return response.json();
}

function changeLanguage(locale) {
  const select = document.querySelector("#interface-language");
  if (!select) return false;
  select.value = locale;
  if (select.value !== locale) return false;
  select.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
}

function matchesLocale([locale, create, open]) {
  const visibleHeadings = Array.from(document.querySelectorAll("aside section h2"))
    .filter(heading => heading.getClientRects().length > 0)
    .map(heading => heading.textContent.trim());
  const direction = locale === "ar" ? "rtl" : "ltr";
  return typeof window.__TAURI_INTERNALS__?.invoke === "function" &&
    document.documentElement.lang === locale &&
    document.documentElement.dir === direction &&
    document.querySelector(".shell")?.dir === direction &&
    document.querySelector("#interface-language")?.value === locale &&
    visibleHeadings.includes(create) && visibleHeadings.includes(open);
}

function openControls({ open, action, directory }) {
  const title = Array.from(document.querySelectorAll("aside section h2"))
    .find(heading => heading.textContent.trim() === open);
  const field = title?.parentElement.querySelector(".path-picker input");
  const browse = title?.parentElement.querySelector(".path-picker button");
  if (!field || !browse || field.disabled || browse.disabled) return false;
  if (action === "focus-path") {
    if (directory) {
      field.value = directory;
      field.dispatchEvent(new Event("input", { bubbles: true }));
    }
    field.focus();
  }
  if (action === "browse-focused") return document.activeElement === browse;
  if (action === "cancelled") {
    return browse.getAttribute("aria-busy") === "false" &&
      field.value === directory && !document.querySelector("aside [role=alert]");
  }
  if (action === "encryption-on" || action === "encryption-off") {
    const checkbox = title.parentElement.querySelector("input[type=checkbox]");
    return document.activeElement === checkbox && checkbox?.checked === (action === "encryption-on");
  }
  return document.activeElement === field;
}

async function windowsDesktop(binary, scratch, port) {
  const helper = fileURLToPath(new URL("./locale-dialog.ps1", import.meta.url));
  const powershell = (action, args = []) => run("pwsh.exe", [
    "-NoLogo", "-NoProfile", "-NonInteractive",
    "-File", helper, "-Action", action, "-CdpPort", String(port), ...args,
  ], { windowsHide: true, timeout: 55_000 });

  phase = "Windows clean application profile and free CDP port";
  await powershell("AssertClean");
  const profile = join(scratch, "webview2");
  const env = {
    ...process.env,
    WEBVIEW2_USER_DATA_FOLDER: profile,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
      `--remote-debugging-port=${port} --remote-debugging-address=127.0.0.1`,
  };
  delete env.WEBVIEW2_BROWSER_EXECUTABLE_FOLDER;
  delete env.WEBVIEW2_WAIT_FOR_SCRIPT_DEBUGGER;
  delete env.WEBVIEW2_PIPE_FOR_SCRIPT_DEBUGGER;
  phase = "Windows app launch";
  const { child, requireLive } = launch(binary, [], { env, cwd: dirname(binary) });
  cleanup.push(async () => {
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      await run("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], {
        windowsHide: true,
        timeout: 8000,
      }).catch(() => {
        if (child.exitCode === null && child.signalCode === null) child.kill();
      });
    }
  });
  requireLive();
  const appProcess = ["-AppProcessId", String(child.pid)];
  phase = "Windows loopback listener ownership";
  await powershell("AssertLoopback", [...appProcess, "-ProfilePath", profile]);
  const origin = `http://127.0.0.1:${port}`;
  phase = "Windows WebView2 CDP readiness and private profile";
  const cdpUrl = await waitFor(async () => {
    requireLive();
    const version = await json(origin + "/json/version").catch(() => null);
    if (!version?.webSocketDebuggerUrl) return false;
    const endpoint = new URL(version.webSocketDebuggerUrl);
    if (endpoint.protocol !== "ws:" || endpoint.port !== String(port) ||
      !["127.0.0.1", "localhost", "[::1]"].includes(endpoint.hostname) ||
      !endpoint.pathname.startsWith("/devtools/browser/") ||
      endpoint.username || endpoint.password || endpoint.search || endpoint.hash) return false;
    endpoint.hostname = "127.0.0.1";
    return endpoint.href;
  }, 30_000);
  if (!(await stat(profile)).isDirectory()) throw new Error("WebView2 profile unavailable");
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.connectOverCDP(cdpUrl, { timeout: 20_000 });
  cleanup.push(() => browser.close());
  phase = "Windows native Tauri window";
  const page = await waitFor(() => {
    requireLive();
    return browser.contexts().flatMap(context => context.pages()).find(candidate =>
      /^https?:\/\/tauri\.localhost\//.test(candidate.url()));
  });
  await page.bringToFront();
  return {
    page,
    evaluate: (fn, input) => page.evaluate(fn, input),
    key: key => page.keyboard.press(key),
    async dismissDialog(title, locale) {
      phase = `${locale} Windows picker title and Escape`;
      try {
        await powershell("DismissPicker", [...appProcess, "-Title", title]);
      } catch (error) {
        if (error.code === 21) phase = `${locale} Windows picker title`;
        if (error.code === 22) phase = `${locale} Windows picker keyboard focus`;
        if (error.code === 23) phase = `${locale} Windows picker Escape`;
        throw error;
      }
    },
  };
}

async function xdo(...args) {
  const { stdout } = await run("xdotool", args, { timeout: 6000 });
  return stdout.trim();
}

async function windowsMatching(...args) {
  const result = await xdo("search", "--onlyvisible", ...args).catch(() => "");
  return result.split(/\s+/).filter(id => /^\d+$/.test(id));
}

async function linuxDesktop(binary, scratch, port) {
  const profile = {
    XDG_CONFIG_HOME: join(scratch, "config"),
    XDG_CACHE_HOME: join(scratch, "cache"),
    XDG_DATA_HOME: join(scratch, "data"),
    XDG_STATE_HOME: join(scratch, "state"),
    XDG_RUNTIME_DIR: join(scratch, "runtime"),
  };
  await Promise.all(Object.values(profile).map(path => mkdir(path, { mode: 0o700 })));
  phase = "Linux loopback WebKitWebDriver startup";
  const { child, requireLive } = launch(
    "WebKitWebDriver", [`--port=${port}`, "--host=127.0.0.1"], {
      detached: true,
      env: {
        ...process.env,
        ...profile,
        HOME: scratch,
        TAURI_WEBVIEW_AUTOMATION: "true",
        GDK_BACKEND: "x11",
        GTK_USE_PORTAL: "0",
        WEBKIT_DISABLE_DMABUF_RENDERER: "1",
      },
    },
  );
  const origin = `http://127.0.0.1:${port}`;
  let session;
  const api = async (method, path, body, timeout) => {
    const result = await json(origin + path, {
      method,
      headers: { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }, timeout);
    if (result.value?.error) throw new Error("WebDriver command failed");
    return result.value;
  };
  cleanup.push(async () => {
    if (session) await api("DELETE", session, undefined, 3000).catch(() => {});
    if (child.pid) {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch (error) {
        if (error.code !== "ESRCH") throw error;
      }
    }
  });
  await waitFor(async () => {
    requireLive();
    return (await api("GET", "/status").catch(() => null))?.ready;
  }, 30_000);
  phase = "Linux WebKitWebDriver native session";
  const { sessionId } = await api("POST", "/session", {
    capabilities: {
      alwaysMatch: { "webkitgtk:browserOptions": { binary, args: [] } },
    },
  }, 45_000);
  if (!sessionId) throw new Error("Missing WebDriver session");
  session = "/session/" + encodeURIComponent(sessionId);

  phase = "Linux native window identity";
  const { id, pid } = await waitFor(async () => {
    requireLive();
    for (const id of await windowsMatching("--name", "^900Project$")) {
      const pid = await xdo("getwindowpid", id).catch(() => "");
      if (!/^\d+$/.test(pid)) continue;
      const [executable, identity] = await Promise.all([
        realpath(`/proc/${pid}/exe`).catch(() => ""),
        readFile(`/proc/${pid}/stat`, "utf8").catch(() => ""),
      ]);
      const [, , processGroup] = identity.slice(identity.lastIndexOf(")") + 2).split(" ");
      if (executable === binary && Number(processGroup) === child.pid) return { id, pid };
    }
    return false;
  });
  await xdo("windowfocus", "--sync", id);
  return {
    evaluate: (fn, input) => api("POST", session + "/execute/sync", {
      script: `return (${fn.toString()})(arguments[0]);`,
      args: [input],
    }),
    key: key => xdo("key", "--clearmodifiers", x11Keys[key]),
    async dismissDialog(title, locale) {
      const findPicker = async () => {
        for (const window of await windowsMatching("--pid", pid)) {
          if (await xdo("getwindowname", window).catch(() => "") === title) return window;
        }
        return false;
      };
      phase = `${locale} GTK picker title`;
      const picker = await waitFor(findPicker);
      phase = `${locale} GTK picker Escape`;
      await xdo("windowfocus", "--sync", picker, "key", "--clearmodifiers", "Escape");
      await waitFor(async () => !await findPicker());
      await xdo("windowfocus", "--sync", id);
    },
  };
}

try {
  const installed = process.platform === "win32" && process.argv.length === 4 && process.argv[3] === "--installed";
  if ((!installed && process.argv.length !== 3) || (!linux && (
    process.platform !== "win32" ||
    process.env.GITHUB_ACTIONS !== "true" || process.env.RUNNER_ENVIRONMENT !== "github-hosted"
  )) || (linux && (!process.env.DISPLAY || !process.env.DBUS_SESSION_BUS_ADDRESS))) {
    throw new Error("Unsupported locale smoke configuration");
  }
  phase = "desktop app executable";
  const binary = await realpath(process.argv[2]);
  if (!(await stat(binary)).isFile()) throw new Error("Missing executable");
  phase = "isolated smoke profile";
  const scratch = await mkdtemp(join(tmpdir(), "project-locale-"));
  cleanup.push(() => rm(scratch, { recursive: true, force: true, maxRetries: 8, retryDelay: 200 }));
  const directory = join(scratch, "picker");
  await mkdir(directory, { mode: 0o700 });
  const port = await reserveLoopbackPort();
  const desktop = await (linux ? linuxDesktop : windowsDesktop)(binary, scratch, port);

  phase = "initial English workspace form";
  await waitFor(() => desktop.evaluate(matchesLocale, locales[0]), 30_000);
  for (const entry of locales) {
    const [locale, , open, pickerTitle] = entry;
    phase = `${locale} workspace labels and document direction`;
    if (!await desktop.evaluate(changeLanguage, locale)) throw new Error("Missing locale option");
    await waitFor(() => desktop.evaluate(matchesLocale, entry));

    const controls = { open, directory };
    const check = action => desktop.evaluate(openControls, { ...controls, action });
    phase = `${locale} Open path focus`;
    await waitFor(() => check("focus-path"));
    phase = `${locale} Tab from Open path to Browse`;
    await desktop.key("Tab");
    await waitFor(() => check("browse-focused"));
    phase = `${locale} Shift+Tab from Browse to Open path`;
    await desktop.key("Shift+Tab");
    await waitFor(() => check("path-focused"));

    phase = `${locale} keyboard activation of the native workspace picker`;
    await desktop.key("Tab");
    await waitFor(() => check("browse-focused"));
    await desktop.key("Enter");
    await desktop.dismissDialog(pickerTitle, locale);
    phase = `${locale} keyboard interaction after closing the picker`;
    await waitFor(() => desktop.evaluate(openControls, { open, action: "focus-path" }));
    await desktop.key("Tab");
    await waitFor(() => check("browse-focused"));
    await desktop.key("Tab");
    await waitFor(() => check("encryption-off"));
    await desktop.key("Space");
    await waitFor(() => check("encryption-on"));
    await desktop.key("Space");
    await waitFor(() => check("encryption-off"));

    phase = `${locale} workspace form after cancelling picker`;
    await waitFor(() => check("cancelled"));
    if ((await readdir(directory)).length !== 0) throw new Error("Picker directory changed");
  }
  if (installed) {
    phase = "installed Windows version and catalogs";
    const { installedJourney } = await import("./installed-journey.mjs");
    await installedJourney(desktop.page, scratch, locales, (name) => { phase = name; });
  }
} catch (error) {
  // A raw assertion can contain workspace paths and file contents. Report only
  // a fixed test phase and the source line of the failing check.
  const source = error?.stack?.match(/installed-(?:journey|tasks|sharing)\.mjs:\d+/)?.[0];
  console.error(`FAIL: desktop locale smoke at ${phase}${source ? " in " + source : ""}`);
  process.exitCode = 1;
} finally {
  for (const stop of cleanup.reverse()) {
    try {
      await stop();
    } catch {
      console.error("FAIL: desktop locale smoke cleanup");
      process.exitCode = 1;
    }
  }
}

if (!process.exitCode) {
  console.log(`PASS: ${linux ? "WebKitGTK" : "WebView2"} verified workspace forms, keyboard focus, and native picker titles in all six languages.`);
}
