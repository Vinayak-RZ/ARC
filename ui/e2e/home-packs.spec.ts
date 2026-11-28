import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test.describe("Home packs", () => {
  test("shows the collaboration and filters examples by pack", async ({ page }) => {
    await page.goto(`${BASE}/?view=home`);
    await expect(page.getByRole("heading", { name: "You and the agent" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Open the series RLC step" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Connect an agent" })).toBeVisible();
    await page.getByRole("group", { name: "Filter examples by pack" }).getByRole("button", { name: "Power electronics" }).click();
    await expect(page.getByText(/rectifier/i).first()).toBeVisible();
  });
});