import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test.describe("product navigation", () => {
  test("Problems nav clears open problem", async ({ page }) => {
    await page.goto(`${BASE}/?view=home`);
    await page.evaluate(() => localStorage.setItem("arc-sidebar-collapsed", "0"));
    await page.reload();
    // Open first recent or skip if empty — use URL deep link if samples exist later
    const recent = page.locator(".sidebar-recent-item").first();
    if (await recent.count()) {
      await recent.click();
      await expect(page.locator(".page-crumb")).toContainText("Problems");
      await page.getByRole("button", { name: "Problems", exact: true }).click();
      await expect(page.locator("main h1")).toHaveText("Problems");
      await expect(page).toHaveURL(/view=problems/);
      await expect(page).not.toHaveURL(/problem=/);
    } else {
      await page.getByRole("button", { name: "Problems", exact: true }).click();
      await expect(page).toHaveURL(/view=problems/);
    }
  });

  test("browser back returns to previous view", async ({ page }) => {
    await page.goto(`${BASE}/?view=home`);
    await page.getByRole("button", { name: "Problems", exact: true }).first().click();
    await expect(page).toHaveURL(/view=problems/);
    await page.getByRole("button", { name: "Library", exact: true }).first().click();
    await expect(page).toHaveURL(/view=library/);
    await page.goBack();
    await expect(page).toHaveURL(/view=problems/);
  });

  test("a mistyped address opens Home, and view=agents opens Agents", async ({ page }) => {
    await page.goto(`${BASE}/?view=nonsense`);
    await expect(page.getByRole("heading", { level: 1, name: "Electrical engineering you can touch." })).toBeVisible();
    await page.goto(`${BASE}/?view=agents`);
    await expect(page.locator(".product-sidebar [aria-current='page']")).toHaveText("Agents");
  });

  test("a studio starts with the sidebar as icons on a laptop, and remembers when it is opened", async ({ page }) => {
    const shell = page.locator(".product-shell");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE}/`);
    await page.evaluate(() => { localStorage.removeItem("arc-sidebar-collapsed"); localStorage.removeItem("arc-sidebar-collapsed-studio"); });
    await page.goto(`${BASE}/?view=studio&tab=machine`);
    await expect(shell).toHaveClass(/is-sidebar-collapsed/);
    await page.locator(".product-sidebar").getByRole("button", { name: "Learn", exact: true }).click();
    await expect(shell).not.toHaveClass(/is-sidebar-collapsed/);
    await page.goto(`${BASE}/?view=studio&tab=machine`);
    await page.getByRole("button", { name: "Expand sidebar" }).click();
    await page.reload();
    await expect(shell).not.toHaveClass(/is-sidebar-collapsed/);
  });

  test("sidebar shows page names, collapses, and remembers it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${BASE}/?view=home`);
    await page.evaluate(() => localStorage.removeItem("arc-sidebar-collapsed"));
    await page.reload();
    const shell = page.locator(".product-shell");
    await expect(shell).not.toHaveClass(/is-sidebar-collapsed/);
    await expect(page.locator(".product-sidebar").getByText("Learn", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await expect(shell).toHaveClass(/is-sidebar-collapsed/);
    await page.reload();
    await expect(shell).toHaveClass(/is-sidebar-collapsed/);
  });
});
