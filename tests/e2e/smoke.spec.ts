import { expect, test } from "@playwright/test";

test("renders the limited browser shell without native IPC", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("900Project");
  await expect(page.getByRole("heading", { name: "900Project" })).toBeVisible();
  await expect(page.getByLabel("Release version v0.1.0")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Create workspace" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Open workspace" })).toBeVisible();
  await expect(page.locator(".shell")).toHaveAttribute("dir", "ltr");
  expect(
    await page.evaluate(() => "__TAURI_INTERNALS__" in window)
  ).toBe(false);
});
