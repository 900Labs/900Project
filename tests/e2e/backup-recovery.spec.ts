import { expect, test } from "@playwright/test";

test("review a backup before opening a separate, locked copy", async ({ page }) => {
  await page.addInitScript(() => {
    let opened = false;
    const summary = {
      encrypted: true, project_count: 2, task_count: 8,
      attachment_count: 3, attachment_bytes: 432, fingerprint: "fixture",
    };
    const status = () => ({
      is_open: opened, encrypted: opened, workspace_path: opened ? "recovered.sqlite" : null,
    });
    Object.defineProperty(window, "__TAURI_INTERNALS__", {
      value: {
        async invoke(command: string, args?: { request?: Record<string, unknown> }) {
          const request = args?.request;
          switch (command) {
            case "workspace_status": return status();
            case "app_lock_status": return { enabled: opened, locked: opened };
            case "updater_status": return { enabled: false, platform: "linux" };
            case "plugin:dialog|open": return "sample.backup.sqlite";
            case "plugin:dialog|save": return "recovered.sqlite";
            case "workspace_backup_verify":
              if (request?.backup_path === "sample.backup.sqlite" && request.encrypted) return summary;
              break;
            case "workspace_backup_restore":
              if (request?.fingerprint === summary.fingerprint && request.output_path === "recovered.sqlite") {
                return summary;
              }
              break;
            case "workspace_open":
              if (request?.workspace_path === "recovered.sqlite" && request.encrypted) {
                opened = true;
                return status();
              }
          }
          throw new Error("Unexpected synthetic request");
        },
      },
    });
  });
  await page.goto("/");
  const recovery = page.locator(".recovery");
  const button = (name: string) => recovery.getByRole("button", { name, exact: true });
  await expect(button("Restore a backup")).toBeInViewport();
  await button("Restore a backup").click();
  await expect(recovery.getByLabel("Backup database")).toBeFocused();
  await button("Browse for backup").click();
  await recovery.getByLabel("Encrypted backup").check();
  await expect(button("Verify backup")).toBeDisabled();
  const sample = crypto.randomUUID();
  await recovery.getByLabel("Backup passphrase").fill(sample);
  await button("Verify backup").click();
  await expect(recovery.getByRole("heading", { name: "Backup verified" })).toBeFocused();
  await expect(recovery.locator("dd")).toHaveText(["2", "8", "3", "432 byte"]);
  await expect(button("Restore to new location")).toBeDisabled();
  await button("Browse for restore location").click();
  await button("Restore to new location").click();
  await expect(recovery.getByRole("heading", { name: "Backup restored" })).toBeFocused();
  await expect(recovery.getByText("recovered.sqlite")).toBeVisible();
  await expect(button("Open restored workspace")).toBeDisabled();
  await recovery.getByLabel("Restored workspace passphrase").fill(sample);
  await button("Open restored workspace").click();
  await expect(page.getByRole("heading", { name: "Workspace locked" })).toBeVisible();
  await expect(recovery).toHaveCount(0);
});
