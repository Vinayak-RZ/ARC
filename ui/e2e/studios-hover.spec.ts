import { test, expect, type Page } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const block = (page: Page, name: string) => page.locator(`.bc-st-blk[aria-label="${name}"]`);
const over = async (page: Page, name: string) => {
  const b = (await block(page, name).boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  return b;
};

test.beforeEach(async ({ page }) => {
  await page.goto(`${BASE}/?view=studio`);
  await expect(block(page, "Machines")).toHaveClass(/\bon\b/);
});

test("resting the mouse on a studio opens it, and it stays open", async ({ page }) => {
  await over(page, "Control");
  await expect(block(page, "Control")).toHaveClass(/\bon\b/);
  await page.mouse.move(640, 10); // off the shelf
  await page.waitForTimeout(600);
  await expect(block(page, "Control")).toHaveClass(/\bon\b/);
});

test("passing over a studio opens nothing", async ({ page }) => {
  await over(page, "Control");
  await page.waitForTimeout(100);
  await page.mouse.move(640, 10);
  await page.waitForTimeout(600);
  await expect(block(page, "Machines")).toHaveClass(/\bon\b/);
});

test("blocks sliding under a still mouse do not chain open", async ({ page }) => {
  for (const name of ["Circuit", "Meters", "Signals"]) {
    await over(page, name);
    await page.waitForTimeout(1500);
    await expect(block(page, name)).toHaveClass(/\bon\b/);
  }
});

test("a click that lands just after hover opened the studio does nothing", async ({ page }) => {
  await over(page, "Control");
  await expect(block(page, "Control")).toHaveClass(/\bon\b/);
  await page.mouse.down();
  await page.mouse.up();
  await expect(page).not.toHaveURL(/tab=control/);
  // Touching the plot would stop the idle sway; a dropped click leaves it running.
  const output = block(page, "Control").locator("output");
  const first = (await output.textContent())!;
  await expect(output).not.toHaveText(first);
});

test("narrow windows, where studios are stacked, open on click only", async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 900 });
  await over(page, "Circuit");
  await page.waitForTimeout(700);
  await expect(block(page, "Machines")).toHaveClass(/\bon\b/);
});
