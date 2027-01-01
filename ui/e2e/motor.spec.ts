import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test("the motor starts once all three faults are fixed, on a phone", async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ["clipboard-read", "clipboard-write"] })).newPage();
  await page.goto(`${BASE}/motor`);
  const say = page.getByRole("status").first();
  await expect(say).toContainText("ammeters");
  await expect(page.getByRole("button", { name: /^L2 0\.0 A fuse/ })).toBeVisible();

  await page.getByRole("button", { name: /^L2 .* fuse/ }).click();
  await expect(say).toContainText("nameplate");
  await page.getByRole("button", { name: /^Y Star links/ }).click();
  await expect(say).toContainText("starting resistor");
  await page.getByLabel("Starting resistor").fill("8");

  await expect(page.getByRole("heading", { name: /You fixed it in \d+ seconds/ })).toBeVisible({ timeout: 20000 });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.getByRole("button", { name: "Send this to a friend" }).click();
  await expect(page.getByText("Copied.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`${BASE}/motor.html`);

  await page.getByRole("button", { name: "Break it again" }).click();
  await expect(say).toContainText("ammeters");
  await expect(page.getByRole("heading", { name: /You fixed it/ })).toBeHidden();
});
