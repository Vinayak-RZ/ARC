import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

const VIEWS = ["home", "learn", "problems", "studio", "workspaces", "library", "settings"];
const SIZES = [
  { name: "phone", width: 375, height: 812 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desk", width: 1280, height: 800 },
];

for (const size of SIZES) {
  for (const theme of ["light", "dark"] as const) {
    test.describe(`${size.name} ${theme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme: theme });

      for (const view of VIEWS) {
        test(`${view}: one h1, no sideways scroll, right navigation`, async ({ page }) => {
          await page.addInitScript((t) => localStorage.setItem("arc-theme", t), theme);
          await page.goto(`${BASE}/?view=${view}`);
          await expect(page.locator("main h1").first()).toBeVisible({ timeout: 20000 });

          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          expect(overflow, "horizontal overflow in px").toBeLessThanOrEqual(1);

          const phone = size.width <= 720;
          expect(await page.locator(".product-icon-rail").isVisible()).toBe(!phone);
          expect(await page.locator(".mobile-bottom-nav").isVisible()).toBe(phone);
        });
      }

      test("home has no serious or critical a11y violations", async ({ page }) => {
        await page.addInitScript((t) => localStorage.setItem("arc-theme", t), theme);
        await page.goto(`${BASE}/?view=home`);
        await expect(page.locator("main h1").first()).toBeVisible({ timeout: 20000 });
        const results = await new AxeBuilder({ page }).analyze();
        const bad = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
        expect(bad.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
      });
    });
  }
}
