import { readFile, realpath, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect as playwrightExpect } from "@playwright/test";

const expect = playwrightExpect.configure({ timeout: 20_000 });
const shareCopy = {
  en: ["Status: Completed", "Upcoming: no unfinished tasks or milestones have dates in the next 14 days."],
  fr: ["Statut : Terminé", "À venir : aucune tâche ni aucun jalon en attente dans les 14 prochains jours."],
  es: ["Estado: Completado", "Próximamente: no hay tareas ni hitos pendientes con fecha en los próximos 14 días."],
  ar: ["الحالة: مكتمل", "القادم: لا توجد مهام أو معالم غير مكتملة لها مواعيد خلال الأيام الـ١٤ القادمة."],
  sw: ["Hali: Imekamilika", "Matukio yajayo: hakuna kazi au hatua muhimu ambazo hazijakamilika zenye tarehe katika siku 14 zijazo."],
  hi: ["स्थिति: पूर्ण", "आगामी: अगले 14 दिनों में किसी भी अधूरे कार्य या लंबित मुख्य पड़ाव की तारीख नहीं है।"],
};

function button(scope, name) {
  return scope.getByRole("button", { name, exact: true });
}

function receipt(scope, message) {
  return scope.locator("p.panel-note[role=status]").filter({ hasText: message });
}

async function assertLocation(locator, path) {
  const expected = await realpath(path);
  await expect.poll(async () => {
    const displayed = await locator.allTextContents();
    return displayed.length === 1 && (await realpath(displayed[0]).catch(() => null)) === expected;
  }).toBe(true);
}

function csvRecords(csv, preview) {
  for (const row of [
    "project_name,Clinic",
    "project_status,completed",
    "total_tasks,2",
    "completed_tasks,2",
    "in_progress_tasks,0",
    "overdue_tasks,0",
  ]) {
    expect(csv).toContain(`\n${row}\n`);
  }
  const milestone = csv.match(/^\d{4}-\d{2}-\d{2},milestone,Opening,done,,$/m)?.[0];
  const duration = csv.match(/^tracked_duration_ms,(\d+)$/m)?.[1];
  expect(milestone).toBeDefined();
  expect(duration).toBeDefined();
  const shareField = `"${preview.replaceAll('"', '""')}"`;
  expect(csv.endsWith(`\nWhatsApp share\nmessage\n${shareField}\n`)).toBe(true);
  return { milestone, duration };
}

export async function sharingJourney({ page, locale, step, t, copy, folder, workspace }) {
  const article = (id) => page.locator("article").filter({ has: page.locator(id) });
  const share = page.locator("article").filter({ has: page.locator("textarea[readonly]") });
  const previewBox = share.getByLabel(copy("REPORTS", "sharePreview"), { exact: true });
  const pdf = article("#project-pdf");
  const transfer = article("#workspace-transfer");
  const recovery = page.locator("#backup-recovery-content");
  const recoveryText = (key) => copy("RECOVERY_COPY", key);
  const fileLocation = page.locator(".file-location bdi");
  const tabs = page.locator(".project-tabs");

  async function checkCompletedProject() {
    await expect(button(tabs, "Clinic")).toHaveAttribute("aria-pressed", "true");
    const progress = page.locator("section.progress");
    await expect(button(progress, copy("COMPLETION", "reopenProject"))).toBeEnabled();
    await expect(progress.locator("progress")).toHaveCount(2);
    await expect(progress.locator("progress").nth(0)).toHaveAttribute("value", "2");
    await expect(progress.locator("progress").nth(0)).toHaveAttribute("max", "2");
    await expect(progress.locator("progress").nth(1)).toHaveAttribute("value", "1");
    await expect(progress.locator("progress").nth(1)).toHaveAttribute("max", "1");
    await button(page.locator("#task-board"), copy("TASKS", "list")).click();
    for (const title of ["Order paint", "Paint room"]) {
      await expect(page.locator("#task-board").getByText(title, { exact: true })).toBeVisible();
    }
    await expect(article("#project-milestones").getByText("Opening", { exact: true })).toBeVisible();
    const entries = page.locator("article.panel").filter({
      has: page.getByText(copy("TASKS", "recentTimeEntries"), { exact: true }),
    });
    await expect(entries.locator(".task-row").first()).toBeVisible();
  }

  async function exportFile(panel, field, action, path) {
    await panel.getByLabel(t(field)).fill(path);
    await button(panel, t(action)).click();
    const saved = receipt(panel, copy("REPORTS", "fileSaved"));
    await expect(saved).toBeVisible();
    await assertLocation(saved.locator("bdi"), path);
    const contents = await readFile(path);
    expect(contents.length).toBeGreaterThan(0);
    return contents;
  }

  function exportCsv(name) {
    return exportFile(share, "exports.reportCsvPath", "exports.reportCsvButton", join(folder, name));
  }

  step("Completed project WhatsApp preview");
  await checkCompletedProject();
  await expect(previewBox).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
  await expect(share.getByText(copy("REPORTS", "upcomingEmpty"), { exact: true })).toBeVisible();
  const preview = await previewBox.inputValue();
  const normalized = preview.replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");
  const lines = normalized.split("\n");
  expect(lines[0]).toContain("Clinic");
  expect(lines[1]).toBe(shareCopy[locale][0]);
  expect(lines.at(-1)).toBe(shareCopy[locale][1]);
  expect(normalized).not.toMatch(/Order paint|Paint room|Opening/);

  step("PDF pack export and collision");
  const packPath = join(folder, "clinic-pack.pdf");
  const pack = await exportFile(pdf, "exports.outputPath", "exports.pdfButton", packPath);
  expect(pack.subarray(0, 5).toString()).toBe("%PDF-");
  expect(pack.subarray(-32).toString()).toMatch(/%%EOF\s*$/);
  const collision = join(folder, "collision.pdf");
  const original = "Synthetic existing file.\n";
  await writeFile(collision, original, { flag: "wx" });
  await pdf.getByLabel(t("exports.outputPath")).fill(collision);
  await button(pdf, t("exports.pdfButton")).click();
  await expect(pdf.getByRole("alert")).toHaveText(copy("NATIVE_ERRORS", "file_exists"));
  await expect(receipt(pdf, copy("REPORTS", "fileSaved"))).toHaveCount(0);
  expect(await readFile(collision, "utf8")).toBe(original);
  // A failed destination is still an unsaved draft. Restore the last saved path.
  await pdf.getByLabel(t("exports.outputPath")).fill(packPath);

  step("Report CSV export");
  const records = csvRecords((await exportCsv("clinic-report.csv")).toString("utf8"), preview);

  step("Portable project export");
  const bundlePath = join(folder, "clinic.900proj");
  const bundle = await exportFile(transfer, "transfer.bundleExportPath", "transfer.bundleExportButton", bundlePath);
  expect(bundle.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 3, 4]))).toBe(true);

  step("Backup file and localized receipt");
  const backupPath = join(folder, "backup.sqlite");
  const restoredPath = join(folder, "restored.sqlite");
  const overview = page.locator("section.overview");
  const totals = await Promise.all(["overview.projects", "overview.tasks"].map((key) =>
    overview.locator("article").filter({
      has: page.getByRole("heading", { name: t(key), exact: true }),
    }).locator("p").innerText()));
  await transfer.getByLabel(t("transfer.backupPath")).fill(backupPath);
  await button(transfer, t("transfer.backupButton")).click();
  const verifyBackup = button(transfer, copy("BACKUP_REMINDERS", "verify"));
  await expect(verifyBackup).toBeEnabled();
  const backup = await readFile(backupPath);
  expect(backup.subarray(0, 16).toString()).toBe("SQLite format 3\0");
  const bytes = await page.evaluate(({ locale, size }) =>
    new Intl.NumberFormat(locale === "ar" ? "ar-u-nu-arab" : locale).format(size),
  { locale, size: backup.length });
  const backupReceipt = receipt(transfer, copy("REPORTS", "backupReceipt").replace("{bytes}", bytes));
  await expect(backupReceipt).toBeVisible();
  await assertLocation(backupReceipt.locator("bdi"), backupPath);

  step("Verify and restore the backup");
  await verifyBackup.click();
  const source = recovery.getByLabel(recoveryText("sourcePath"), { exact: true });
  await expect(source).toBeFocused();
  await expect(source).toHaveValue(backupPath);
  await button(recovery, recoveryText("verify")).click();
  const result = recovery.locator(".recovery-result h2");
  await expect(result).toHaveText(recoveryText("verified"));
  await expect(result).toBeFocused();
  await expect(recovery.locator(".encryption-status")).toHaveText(recoveryText("unencrypted"));
  for (const [index, key] of ["projects", "tasks"].entries()) {
    const total = recovery.locator(".recovery-totals div").filter({
      has: page.getByText(recoveryText(key), { exact: true }),
    });
    await expect(total.locator("dd")).toHaveText(totals[index]);
  }
  const restore = button(recovery, recoveryText("restore"));
  await expect(restore).toBeDisabled();
  await recovery.getByLabel(recoveryText("destinationPath"), { exact: true }).fill(restoredPath);
  await restore.click();
  await expect(result).toHaveText(recoveryText("restored"));
  await assertLocation(recovery.locator(".restored-location dd"), restoredPath);
  expect((await stat(workspace)).isFile()).toBe(true);
  expect((await readFile(backupPath)).equals(backup)).toBe(true);

  step("Confirm completed records in restored workspace");
  await button(recovery, recoveryText("open")).click();
  await assertLocation(fileLocation, restoredPath);
  await checkCompletedProject();
  expect(csvRecords((await exportCsv("restored-report.csv")).toString("utf8"), preview)).toEqual(records);

  step("Import into separate workspace");
  const studio = join(folder, "studio.sqlite");
  if ((await page.locator("details.file-panels").getAttribute("open")) === null) {
    await page.locator("#workspace-files").click();
  }
  await page.locator("#create-path").fill(studio);
  const createPanel = page.locator("section.setup-form").filter({ has: page.locator("#create-path") });
  await button(createPanel, t("common.create")).click();
  await expect(page.locator("#project-name")).toBeFocused();
  await assertLocation(fileLocation, studio);
  await expect(tabs.locator("button")).toHaveCount(0);
  const settings = article("#workspace-settings");
  await button(settings, t("common.save")).click();
  await expect(settings.getByText(copy("REPORTS", "savedLanguage"), { exact: true })).toBeVisible();
  await page.locator("#project-name").fill("Signage");
  await button(page.locator(".project-creator"), copy("PROJECTS", "addProject")).click();
  await expect(button(tabs, "Signage")).toHaveAttribute("aria-pressed", "true");
  await page.locator("#import-project").fill(bundlePath);
  const applyImport = page.locator("#apply-project-import");
  await expect(applyImport).toHaveText(t("transfer.bundleImportButton"));
  await applyImport.click();
  await expect(receipt(transfer, copy("SHARING", "projectImported")).locator("bdi")).toHaveText("Clinic");
  await expect(button(tabs, "Signage")).toHaveAttribute("aria-pressed", "true");

  step("Cancel imported project navigation with draft");
  const openImported = page.locator("#open-imported-project");
  await expect(openImported).toHaveText(copy("SHARING", "openImportedProject"));
  const draft = page.locator("#task-title");
  await draft.fill("Pending draft");
  const dialog = page.getByRole("alertdialog", { name: copy("DRAFT_SAFETY_COPY", "title"), exact: true });
  const cancel = button(dialog, copy("DRAFT_SAFETY_COPY", "cancel"));
  await openImported.click();
  await expect(cancel).toBeFocused();
  await cancel.click();
  await expect(dialog).toBeHidden();
  await expect(draft).toHaveValue("Pending draft");
  await expect(button(tabs, "Signage")).toHaveAttribute("aria-pressed", "true");

  step("Confirm completed records in imported project");
  await openImported.click();
  await button(dialog, copy("DRAFT_SAFETY_COPY", "discard")).click();
  await expect(page.locator("#project-roster")).toBeFocused();
  await checkCompletedProject();
  expect(csvRecords((await exportCsv("imported-report.csv")).toString("utf8"), preview)).toEqual(records);
  await assertLocation(fileLocation, studio);
}
