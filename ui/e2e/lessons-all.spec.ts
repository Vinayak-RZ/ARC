import { readdirSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

// Every folder in src/explore/lessons is a lesson, so a new one is checked without touching this file.
const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const LESSONS = readdirSync(new URL("../src/explore/lessons", import.meta.url), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);

for (const id of LESSONS) {
  test(`lesson ${id}: each step opens unsolved, fits a phone and passes the accessibility scan`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${BASE}/?view=learn&tab=explore&focus=${id}`);
    const steps = page.getByRole("navigation", { name: "Steps" }).getByRole("button");
    await expect(steps.first()).toBeVisible({ timeout: 30_000 });
    const count = await steps.count();
    expect(count).toBeGreaterThanOrEqual(3);
    expect(count).toBeLessThanOrEqual(5);
    for (let i = 0; i < count; i += 1) {
      await steps.nth(i).click();
      await expect(page.getByTestId("cx-goal"), `step ${i + 1} is solved before the student starts`).toContainText("Try this");
      await expect(page.getByTestId("cx-say")).not.toBeEmpty();
      expect(await page.locator(".cx-controls > *").count(), `step ${i + 1} has too many controls`).toBeLessThanOrEqual(2);
      for (const [width, theme] of [[1440, "light"], [390, "dark"]] as const) {
        await page.setViewportSize({ width, height: 900 });
        await page.evaluate((t) => { document.documentElement.dataset.theme = t; }, theme);
        const over = await page.locator(".product-workspace").evaluate((el) => el.scrollWidth - el.clientWidth);
        expect(over, `step ${i + 1} scrolls sideways at ${width}px`).toBeLessThanOrEqual(0);
        // Colours fade when the theme changes, and the scan must not read them half way.
        await page.waitForTimeout(250);
        const scan = await new AxeBuilder({ page }).include(".cx-inner").analyze();
        expect(scan.violations.map((v) => `${v.id}: ${v.nodes[0].target}`), `step ${i + 1}, ${theme}`).toEqual([]);
      }
    }
    expect(errors).toEqual([]);
  });
}
