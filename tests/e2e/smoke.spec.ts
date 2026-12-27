import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const { version } = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));

test("renders the limited browser shell without native IPC", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("900Project");
  await expect(page.getByRole("heading", { name: "900Project" })).toBeVisible();
  await expect(page.getByLabel(`Release version v${version}`)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Create workspace" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Open workspace" })).toBeVisible();
  await expect(page.locator(".shell")).toHaveAttribute("dir", "ltr");
  expect(
    await page.evaluate(() => "__TAURI_INTERNALS__" in window)
  ).toBe(false);
});

test("renders workspace creation and open forms", async ({ page }) => {
  await page.goto("/");

  const sidebar = page.locator(".sidebar");

  await expect(
    sidebar.getByRole("heading", { name: "Create workspace" })
  ).toBeVisible();
  await expect(
    sidebar.getByRole("heading", { name: "Open workspace" })
  ).toBeVisible();

  await expect(sidebar.getByLabel("SQLite path")).toHaveCount(2);
  await expect(sidebar.getByLabel("Encrypt with SQLCipher")).toHaveCount(1);
  await expect(sidebar.getByLabel("This workspace is encrypted")).toHaveCount(1);

  const createPanel = sidebar
    .locator("section.panel")
    .filter({ hasText: "Create workspace" });
  await createPanel.getByLabel("Encrypt with SQLCipher").check();
  await expect(createPanel.getByLabel("Passphrase")).toBeVisible();

  const openPanel = sidebar
    .locator("section.panel")
    .filter({ hasText: "Open workspace" });
  await openPanel.getByLabel("This workspace is encrypted").check();
  await expect(openPanel.getByRole("note")).toContainText(".attachments");
  await expect(openPanel.getByRole("note")).toContainText("v0.1.2");
  await expect(openPanel.getByLabel("Passphrase")).toBeVisible();
});

test("keeps project actions out of the way until a workspace opens", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Start with a workspace" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Restore a backup" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add project" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add task" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Kanban" })).toHaveCount(0);
});

test("identifies an empty workspace path and an omitted passphrase", async ({ page }) => {
  await page.goto("/");
  const open = page.locator(".sidebar .panel").filter({ hasText: "Open workspace" });
  const path = open.getByLabel("SQLite path");
  await open.getByRole("button", { name: "Open", exact: true }).click();
  await expect(path).toBeFocused();
  await expect(path).toHaveAccessibleDescription("Choose a workspace file.");
  await path.fill("sample.sqlite");
  await open.getByLabel("This workspace is encrypted").check();
  await path.press("Enter");
  await expect(open.getByLabel("Passphrase")).toBeFocused();
  await expect(open.getByRole("alert")).toBeInViewport();
  await expect(open.getByRole("alert")).toHaveText("Enter the passphrase for the encrypted workspace.");
});

test("defaults to LTR layout and English locale", async ({ page }) => {
  await page.goto("/");

  await expect(page.locator(".shell")).toHaveAttribute("dir", "ltr");
  expect(await page.evaluate(() => document.documentElement.lang)).toBe("en");
});
