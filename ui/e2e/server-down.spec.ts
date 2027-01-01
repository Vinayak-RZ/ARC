import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test("with the server down one strip says so, lessons still work, and the page recovers by itself", async ({ page }) => {
  await page.route("**/api/**", (r) => r.abort());
  await page.goto(`${BASE}/?view=learn`);
  const strip = page.getByText("Arc is not answering.");
  await expect(strip).toBeVisible();
  await expect(page.getByText("Your courses did not load")).toBeVisible();

  await page.getByRole("tab", { name: "Explore" }).click();
  await expect(page.getByRole("button", { name: /Balancing a bridge/ })).toBeVisible();

  await page.getByRole("tab", { name: "Semesters" }).click();
  await page.unroute("**/api/**");
  await expect(strip).toBeHidden();
  await expect(page.locator(".learn-subject-card").first()).toBeVisible();
});

for (const [tab, name] of [["digital", "Digital"], ["control", "Control"]]) {
  test(`${name} Studio explains itself when the server is down, and opens when it is back`, async ({ page }) => {
    await page.route("**/api/**", (r) => r.abort());
    await page.goto(`${BASE}/?view=studio&tab=${tab}`);
    const box = page.locator(".mascot-state-error");
    if (tab === "digital") {
      await expect(box).toContainText("Studio did not start");
      await expect(box).not.toContainText("fetch");
      expect((await box.boundingBox())!.width).toBeGreaterThan(300);
    }
    await expect(page.getByText("Arc is not answering.").first()).toBeVisible();
    await page.unroute("**/api/**");
    await expect(page.locator(".server-status")).toBeHidden();
    if (tab === "digital") await expect(page.locator(".react-flow__node").first()).toBeVisible();
  });
}

test("a page or the search box whose file did not arrive opens once the server is back, without a reload", async ({ page }) => {
  // Saving data: nothing is fetched ahead.
  await page.addInitScript(() => Object.defineProperty(navigator, "connection", { value: { saveData: true } }));
  await page.goto(`${BASE}/?view=home`);
  await expect(page.locator("#workspace h1").first()).toBeAttached();
  await page.context().setOffline(true);
  const search = page.getByRole("dialog", { name: "Search Arc" });
  await page.keyboard.press("Control+k");
  await page.locator(".sidebar-nav-item", { hasText: "Learn" }).click();
  await expect(page.locator("#workspace").getByText("This page did not load")).toBeVisible();
  await expect(page.getByText("This page did not load")).toHaveCount(1);
  await expect(page.locator(".server-status")).toBeVisible({ timeout: 40_000 });

  await page.context().setOffline(false);
  await expect(page.locator(".server-status")).toBeHidden({ timeout: 10_000 });
  await expect(page.getByRole("tablist", { name: "Learn sections" })).toBeVisible();
  await expect(search).toBeHidden();
  await page.keyboard.press("Control+k");
  await expect(search).toBeVisible();
});
