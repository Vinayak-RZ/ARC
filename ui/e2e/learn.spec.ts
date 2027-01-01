import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test.describe("Learn page", () => {
  test("S5 preselected, EEC-303 notes, topics to revise, practice recipe", async ({ page }) => {
    await page.goto(`${BASE}/?view=learn&tab=semesters`, { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: "Learn" })).toBeVisible({ timeout: 20000 });
    const s5 = page.getByRole("tab", { name: /Sem 5/ });
    await expect(s5).toHaveAttribute("aria-selected", "true");
    await page.getByRole("button", { name: /Power Electronics/i }).click();
    await page.waitForURL(/\?.*subject=eec-303/, { timeout: 20000 });
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Power Electronics", { timeout: 20000 });
    await expect(page.getByLabel("Topics and lessons").getByRole("button", { name: /rectifiers/i }).first()).toBeVisible();
    await page.getByRole("button", { name: "Open course notes" }).click();
    const frame = page.locator("iframe.learn-notes-frame");
    await expect(frame).toBeVisible();
    await page.getByRole("tab", { name: "Practice" }).click();
    await expect(page.getByRole("region", { name: "Course practice materials" }).getByRole("button", { name: "Past papers and question bank" })).toBeVisible();
  });
});
