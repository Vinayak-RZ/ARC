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

test("the drop-downs of Circuit Studio look the same after Signals Studio as when it is opened first", async ({ page }) => {
  // Saving data: nothing is fetched ahead, so each studio brings its styles when it is opened.
  await page.addInitScript(() => Object.defineProperty(navigator, "connection", { value: { saveData: true } }));
  const select = page.locator(".cs-preset-wrap select");
  const look = () => select.evaluate((el) => {
    const { backgroundImage, paddingRight, fontSize } = getComputedStyle(el);
    return { backgroundImage, paddingRight, fontSize };
  });
  await page.goto(`${BASE}/?view=studio&tab=circuits`);
  await expect(select).toBeVisible();
  const first = await look();
  expect(first.backgroundImage).toContain("svg"); // the arrow

  await page.goto(`${BASE}/?view=studio&tab=signals`);
  await expect(page.getByTestId("signals-studio")).toBeVisible();
  await page.getByRole("button", { name: "Studios", exact: true }).first().click();
  await page.getByRole("button", { name: "Circuit", exact: true }).click();
  await page.getByRole("button", { name: "Open Circuit", exact: true }).click();
  await expect(select).toBeVisible();
  expect(await look()).toEqual(first);
});
