import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const html = (page) => page.locator("html");

test("theme can follow the computer, live and after a reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(`${BASE}/?view=settings&tab=appearance`);
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  await page.getByRole("radio", { name: "Same as system" }).click();
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
  await page.emulateMedia({ colorScheme: "light" });
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("button", { name: "Switch to dark" })).toBeVisible();
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("radio", { name: "Same as system" })).toHaveAttribute("aria-checked", "true");
});

test("font and text size apply, are remembered, and can be reset", async ({ page }) => {
  const outside: string[] = [];
  page.on("request", (r) => { if (!r.url().startsWith(BASE) && r.url().startsWith("http")) outside.push(r.url()); });
  await page.goto(`${BASE}/?view=settings&tab=appearance`);
  const title = page.getByRole("heading", { name: "Appearance", level: 2 });
  const before = (await title.boundingBox())!.height;
  await page.getByRole("radio", { name: /Atkinson/ }).click();
  await page.getByRole("button", { name: "Extra large" }).click();
  await page.reload();
  await expect(title).toHaveCSS("font-family", /Atkinson Hyperlegible/);
  expect((await title.boundingBox())!.height).toBeGreaterThan(before * 1.15);
  await page.getByRole("button", { name: "Reset appearance" }).click();
  await expect(html(page)).toHaveAttribute("data-text", "medium");
  await expect(title).toHaveCSS("font-family", /^Geist/);
  expect(outside, "Arc must not call other servers").toEqual([]);
});
