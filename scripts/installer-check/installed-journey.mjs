import { mkdir, realpath } from "node:fs/promises";
import { join } from "node:path";
import { expect } from "@playwright/test";
import { runnerImport } from "vite";
import { taskJourney } from "./installed-tasks.mjs";
import { sharingJourney } from "./installed-sharing.mjs";

async function firstProject({ page, locale, step, t, copy, folder, workspace }) {
  step("Workspace validation and creation");
  await mkdir(folder);
  await page.locator("#interface-language").selectOption(locale);
  const direction = locale === "ar" ? "rtl" : "ltr";
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
  await expect(page.locator(".shell")).toHaveAttribute("dir", direction);
  const path = page.locator("#create-path");
  if (!(await path.isVisible())) await page.locator("#workspace-files").click();
  await path.fill("");
  await path.press("Enter");
  await expect(path).toHaveAttribute("aria-invalid", "true");
  await expect(path).toBeFocused();
  await path.fill(workspace);
  await path.press("Enter");
  const name = page.locator("#project-name");
  await expect(name).toBeFocused({ timeout: 30_000 });
  const location = await page.locator(".file-location bdi").textContent();
  expect(await realpath(location)).toBe(await realpath(workspace));

  step("Workspace language and blank project");
  await expect(page.locator("#interface-language")).toHaveValue(locale);
  const settings = page.locator("article").filter({ has: page.locator("#workspace-settings") });
  await settings.getByRole("button", { name: t("common.save"), exact: true }).click();
  await expect(settings.getByText(copy("REPORTS", "savedLanguage"), { exact: true })).toBeVisible();
  await expect(page.locator(".project-creator select")).toHaveValue("blank");
  await name.fill("Clinic");
  await name.press("Enter");
  await expect(page.locator("#task-title")).toBeFocused();
  await expect(page.locator(".project-tabs .selected")).toHaveText("Clinic");
}

export async function installedJourney(page, scratch, locales, phase) {
  page.setDefaultTimeout(15_000);
  await expect(page.locator(".release-badge")).toHaveText(`v${process.env.NEW_VERSION}`);
  const { module: { labels } } = await runnerImport("./scripts/installer-check/installed-copy.ts", { logLevel: "silent" });
  for (const [locale] of locales) {
    const folder = join(scratch, locale);
    const workspace = join(folder, "clinic.sqlite");
    const step = (name) => phase(`${locale} ${name}`);
    const context = { page, locale, step, ...labels(locale), folder, workspace };
    await firstProject(context);
    await taskJourney(context);
    await sharingJourney(context);
    console.log(`PASS: installed Windows journey ${locale}`);
  }
}
