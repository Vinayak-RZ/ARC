import { expect, test } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test.describe("Library reference", () => {
  test("a topic chip shows its records at once, and a record reads as words, units and a source", async ({ page }) => {
    await page.goto(`${BASE}/?view=library`);
    await page.getByRole("tab", { name: "Reference" }).click();
    await page.getByRole("button", { name: /^Overhead conductors/ }).click();
    await page.getByRole("button", { name: /ACSR Zebra/ }).click();
    await expect(page.getByRole("heading", { name: /ACSR Zebra/ })).toBeFocused();
    await expect(page.getByText("DC resistance at 20 °C")).toBeVisible();
    await expect(page.getByText("0.06886")).toBeVisible();
    await expect(page.locator(".ref-source")).toContainText("From");
    await expect(page.locator("pre")).toHaveCount(0);
  });

  test("wire sizes are a table in order, and it fits a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto(`${BASE}/?view=library`);
    await page.getByRole("tab", { name: "Reference" }).click();
    await page.getByRole("button", { name: /^NEC wiring/ }).click();
    await page.getByRole("button", { name: /copper allowable ampacity/ }).click();
    const first = page.locator(".ref-table tbody tr");
    await expect(first.nth(0)).toHaveText(/^14/);
    await expect(first.nth(1)).toHaveText(/^12/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const { violations } = await new AxeBuilder({ page }).include(".library-reference").analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
  });
});
