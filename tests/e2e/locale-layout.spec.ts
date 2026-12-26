import { expect, test } from "@playwright/test";

const locales = [
  ["en", "Create workspace"],
  ["fr", "Créer un espace de travail"],
  ["es", "Crear espacio de trabajo"],
  ["ar", "إنشاء مساحة عمل"],
  ["sw", "Unda eneo la kazi"],
  ["hi", "कार्यक्षेत्र बनाएँ"],
] as const;

for (const width of [390, 1024, 1200, 1440, 1920, 2560]) {
  test(`language switching preserves the layout at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 940 });
    await page.goto("/");
    const language = page.locator("#interface-language").first();
    const heading = page.locator(".sidebar .panel h2").first();
    const sidebar = page.locator(".sidebar");
    const content = page.locator(".content");
    const path = sidebar.locator(".path-picker input").first();
    const mixedPath = "/projects/مشروع-नमस्ते.sqlite";

    for (const [locale, title] of [...locales, locales[0]]) {
      await language.selectOption(locale);
      await expect(heading).toHaveText(title);
      await expect(page.locator("html")).toHaveAttribute("lang", locale);
      await expect(page.locator(".shell")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
      await path.fill(mixedPath);
      await expect(path).toHaveValue(mixedPath);
      await expect(path).toHaveCSS("direction", "ltr");

      const side = await sidebar.boundingBox();
      const main = await content.boundingBox();
      const input = await path.boundingBox();
      const picker = await path.locator("..").boundingBox();
      const browse = await path.locator("..").locator("button").boundingBox();
      expect(side && main && input && picker && browse).toBeTruthy();
      if (!side || !main || !input || !picker || !browse) throw new Error("Missing layout boxes");
      expect(input.x).toBeGreaterThanOrEqual(picker.x - 1);
      expect(input.x + input.width).toBeLessThanOrEqual(picker.x + picker.width + 1);
      expect(browse.x).toBeGreaterThanOrEqual(picker.x - 1);
      expect(browse.x + browse.width).toBeLessThanOrEqual(picker.x + picker.width + 1);
      if (width > 1080) {
        expect(Math.abs(side.y - main.y)).toBeLessThanOrEqual(1);
        if (locale === "ar") expect(side.x).toBeGreaterThan(main.x);
        else expect(side.x).toBeLessThan(main.x);
      } else {
        expect(main.y).toBeGreaterThanOrEqual(side.y + side.height - 1);
      }
    }
  });
}
