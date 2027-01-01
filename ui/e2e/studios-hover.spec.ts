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

test("putting the mouse on a studio opens it at once, and it stays open", async ({ page }) => {
  await over(page, "Control");
  // No wait: the studio must be open on the first look.
  expect(await block(page, "Control").getAttribute("class")).toMatch(/\bon\b/);
  await page.mouse.move(640, 10); // off the shelf
  await page.waitForTimeout(600);
  await expect(block(page, "Control")).toHaveClass(/\bon\b/);
});

test("sweeping across the shelf ends on the studio under the mouse", async ({ page }) => {
  const y = (await block(page, "Circuit").boundingBox())!.y + 300;
  for (const x of [8, 1272]) {
    await page.mouse.move(x, y, { steps: 60 });
    await page.waitForTimeout(600);
    const under = await page.evaluate(([px, py]) => document.elementFromPoint(px, py)?.closest(".bc-st-blk")?.getAttribute("aria-label"), [x, y]);
    await expect(page.locator(".bc-st-blk.on")).toHaveAttribute("aria-label", under!);
  }
});

test("blocks sliding under a still mouse do not chain open", async ({ page }) => {
  for (const name of ["Circuit", "Meters", "Signals"]) {
    await over(page, name);
    await page.waitForTimeout(1500);
    await expect(block(page, name)).toHaveClass(/\bon\b/);
  }
});

test("a click from the same spot just after hover opened the studio does nothing", async ({ page }) => {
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
