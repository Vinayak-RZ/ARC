import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test.describe("Home packs", () => {
  test("shows the workspace home, and no Workspaces page outside the desktop app", async ({ page }) => {
    await page.goto(`${BASE}/?view=home`);
    await page.evaluate(() => localStorage.setItem("arc-sidebar-collapsed", "0"));
    await page.reload();
    await expect(page.getByRole("heading", { name: "Your engineering workspace." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Continue working" })).toBeVisible();
    await page.goto(`${BASE}/?view=workspaces`);
    await expect(page.getByRole("heading", { name: "Your engineering workspace." })).toBeVisible();
    await expect(page.getByRole("button", { name: "Workspaces", exact: true })).toHaveCount(0);
  });
});
