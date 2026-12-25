import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test("switching studios never carries one studio's session into another", async ({ page }) => {
  await page.goto(`${BASE}/?view=studio&tab=control`);
  await expect(page).toHaveURL(/session=cs-/, { timeout: 30_000 });
  await page.getByRole("button", { name: "Studios", exact: true }).first().click();
  await expect(page.getByRole("button", { name: "Open studio: Digital Studio" })).toBeVisible();
  await page.getByRole("button", { name: "Open studio: Digital Studio" }).click();
  await expect(page.getByLabel("Page").getByText("Digital Studio")).toBeVisible();
  await expect(page).not.toHaveURL(/session=cs-/);
  await expect(page.locator(".react-flow__node").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Studio did not start")).toHaveCount(0);
});

test("a link to a session that no longer exists opens a fresh one", async ({ page }) => {
  await page.goto(`${BASE}/?view=studio&tab=digital&session=cs-000000000000`);
  await expect(page.locator(".react-flow__node").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Studio did not start")).toHaveCount(0);
});
