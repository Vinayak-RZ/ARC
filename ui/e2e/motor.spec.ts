import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test("the motor starts once all three faults are fixed, on a phone", async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, permissions: ["clipboard-read", "clipboard-write"] })).newPage();
  await page.goto(`${BASE}/motor`);
  const say = page.getByRole("status").first();
  await expect(say).toContainText("missing");
  await expect(page.getByRole("button", { name: /^L2 0\.0 A fuse/ })).toBeVisible();

  await page.getByRole("button", { name: /^L2 .* fuse/ }).click();
  await expect(say).toContainText("nameplate");
  await page.getByRole("button", { name: /^Y Star links/ }).click();
  await expect(say).toContainText("starting resistor");
  await page.getByLabel("Starting resistor").fill("8");

  await expect(page.getByRole("heading", { name: /You fixed it in \d+ seconds/ })).toBeVisible({ timeout: 20000 });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await expect(page.getByLabel("Your Bhawan")).toBeHidden(); // this server keeps no board

  await page.getByRole("button", { name: "Send this to a friend" }).click();
  await expect(page.getByText("Copied.")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain(`${BASE}/motor.html`);

  await page.getByRole("button", { name: "Break it again" }).click();
  await expect(say).toContainText("missing");
  await expect(page.getByRole("heading", { name: /You fixed it/ })).toBeHidden();
});

test("a fix can be counted for a Bhawan where there is a board", async ({ page }) => {
  const rows = [
    { bhawan: "Azad Bhawan", fixes: 3, best_s: 19 },
    { bhawan: "Rajiv Bhawan", fixes: 0, best_s: null as number | null },
  ];
  const sent: unknown[] = [];
  await page.route("**/api/bhawans", async (route) => {
    if (route.request().method() === "POST") {
      sent.push(route.request().postDataJSON());
      rows[1] = { bhawan: "Rajiv Bhawan", fixes: 1, best_s: 7 };
    }
    await route.fulfill({ json: { bhawans: rows } });
  });
  await page.goto(`${BASE}/motor`);
  await page.getByRole("button", { name: /^L2 .* fuse/ }).click();
  await page.getByRole("button", { name: /^Y Star links/ }).click();
  await page.getByLabel("Starting resistor").fill("8");
  const count = page.getByRole("button", { name: "Count it for my Bhawan" });
  await count.click({ timeout: 20000 });
  await expect(page.getByText("Choose your Bhawan first.")).toBeVisible();
  await page.getByLabel("Your Bhawan").selectOption("Rajiv Bhawan");
  await count.click();
  await expect(page.getByText("Counted for Rajiv Bhawan.")).toBeVisible();
  await expect(count).toBeDisabled();
  await expect(page.getByRole("row", { name: /Rajiv Bhawan 1 7 s/ })).toBeVisible();
  expect(sent).toEqual([{ bhawan: "Rajiv Bhawan", seconds: expect.any(Number) }]);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
