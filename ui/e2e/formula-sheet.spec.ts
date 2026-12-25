import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test("a course opens its formula sheet, and only the sheet is printed", async ({ page }) => {
  await page.goto(`${BASE}/?view=learn&subject=eec-204`);
  await page.getByRole("button", { name: "Formula sheet" }).click();
  await expect(page).toHaveURL(/tab=formulas/);
  await expect(page.getByRole("heading", { name: "Control Systems" })).toBeVisible();
  await expect(page.locator(".fs-topic")).toHaveCount(7);
  await expect(page.locator(".katex-error")).toHaveCount(0);
  await page.getByRole("button", { name: "With reminders" }).click();
  await expect(page.getByText("Watch out.").first()).toBeVisible();
  await page.emulateMedia({ media: "print" });
  for (const part of [".product-sidebar", ".app-topbar", ".fs-bar", ".learn-sticky"]) await expect(page.locator(part)).toBeHidden();
  await expect(page.getByRole("heading", { name: "Root locus" })).toBeVisible();
});

test("Test yourself hides every formula until it is tapped", async ({ page }) => {
  await page.goto(`${BASE}/?view=learn&tab=formulas&focus=eec-204`);
  await page.getByRole("button", { name: "Test yourself" }).click();
  await expect(page.locator(".fs-topic .katex")).toHaveCount(0);
  const first = page.locator(".fs-hidden button").first();
  const total = await page.locator(".fs-hidden button").count();
  await first.click();
  await expect(page.locator(".fs-hidden button")).toHaveCount(total - 1);
  await expect(page.locator(".fs-row dd").first()).toBeFocused();
  await expect(page.locator(".fs-topic .katex").first()).toBeVisible();
  await page.getByRole("button", { name: "Formulas", exact: true }).click();
  await expect(page.locator(".fs-hidden")).toHaveCount(0);
});
