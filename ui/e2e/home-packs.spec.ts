import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test.describe("Home packs", () => {
  test("shows the interactive Big colour home, and no Workspaces page outside the desktop app", async ({ page }) => {
    await page.goto(`${BASE}/?view=home`);
    await page.evaluate(() => localStorage.setItem("arc-sidebar-collapsed", "0"));
    await page.reload();
    await expect(page.getByRole("heading", { name: "Electrical engineering you can touch." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Will it oscillate?" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Pick a subject." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Build something." })).toBeVisible();
    await page.goto(`${BASE}/?view=workspaces`);
    await expect(page.getByRole("heading", { name: "Electrical engineering you can touch." })).toBeVisible();
    await expect(page.getByRole("button", { name: "Workspaces", exact: true })).toHaveCount(0);
  });
});
