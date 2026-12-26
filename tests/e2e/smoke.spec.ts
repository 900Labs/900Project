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

test("blocks empty project creation", async ({ page }) => {
  await page.goto("/");

  const projectNameInput = page.getByLabel("Project name");
  await expect(projectNameInput).toBeVisible();
  await expect(projectNameInput).toHaveValue("");

  await page.getByRole("button", { name: "Add project" }).click();

  await expect(page.getByText("Project name is required.")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Last error" })
  ).toBeVisible();
});

test("exposes task view tabs", async ({ page }) => {
  await page.goto("/");

  await expect(
    page.getByRole("button", { name: "Kanban", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "List", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Gantt", exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Calendar", exact: true })
  ).toBeVisible();
});

test("defaults to LTR layout and English locale", async ({ page }) => {
  await page.goto("/");

  await expect(page.locator(".shell")).toHaveAttribute("dir", "ltr");
  expect(await page.evaluate(() => document.documentElement.lang)).toBe("en");
});
