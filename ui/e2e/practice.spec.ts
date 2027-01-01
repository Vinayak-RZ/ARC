import { test, expect } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test("practise: a wrong answer gets a hint, the right one is confirmed, and the next question is new", async ({ page, request }) => {
  let url = "";
  page.on("request", (r) => { if (r.method() === "GET" && r.url().includes("/api/practice/")) url = new URL(r.url()).pathname + new URL(r.url()).search; });
  await page.goto(`${BASE}/?view=solve&focus=practice`);
  await page.getByRole("button", { name: "Relay operating time" }).click();
  await expect(page.getByRole("heading", { name: "Find the relay time" })).toBeVisible();
  const first = url;
  const right = (await (await request.post(`${BASE}${url}`, { data: { show: true } })).json()).answer.value;
  const box = page.getByLabel("Your answer");
  await box.fill(String(right * 1000));
  await page.getByRole("button", { name: "Check" }).click();
  await expect(page.getByText("Check prefixes")).toBeVisible();
  await expect(page.locator(".sv-answer")).toHaveCount(0);
  await box.fill(right.toFixed(3));
  await box.press("Enter");
  await expect(page.getByText("That is right.")).toBeVisible();
  await expect(page.locator(".sv-answer")).toBeVisible();
  await page.getByRole("button", { name: "Next question" }).click();
  await expect(box).toHaveValue("");
  await expect.poll(() => url).not.toBe(first);
});

test("practise: the answer can be shown, and a mix picks any kind", async ({ page }) => {
  await page.goto(`${BASE}/?view=solve&focus=practice`);
  await page.getByRole("button", { name: "Surprise me" }).click();
  await page.getByLabel("Your answer").fill("123456789");
  await page.getByRole("button", { name: "Check" }).click();
  await page.getByRole("button", { name: "Show the answer" }).click();
  await expect(page.locator(".sv-answer")).toBeVisible();
  await expect(page.getByText("That is right.")).toHaveCount(0);
});

test("practise fits a phone and passes the accessibility scan", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const focus of ["practice", "practice-equal_area_critical"]) {
    await page.goto(`${BASE}/?view=solve&focus=${focus}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForTimeout(400);
    expect(await page.locator(".product-workspace").evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    expect((await new AxeBuilder({ page }).include(".bc-pr, .sv").analyze()).violations.map((v) => `${v.id}: ${v.nodes[0].target}`)).toEqual([]);
  }
});

test("practise: a missed question waits under To try again, and leaves once one is right first time", async ({ page, request }) => {
  let url = "";
  page.on("request", (r) => { if (r.method() === "GET" && r.url().includes("/api/practice/")) url = new URL(r.url()).pathname + new URL(r.url()).search; });
  await page.goto(`${BASE}/?view=solve&focus=practice`);
  await expect(page.getByRole("heading", { level: 1, name: "Practise" })).toBeVisible();
  await expect(page.getByRole("region", { name: "To try again" })).toHaveCount(0);
  await page.getByRole("button", { name: "Relay operating time" }).click();
  const box = page.getByLabel("Your answer");
  await box.fill("123456789");
  await box.press("Enter");
  await expect(page.getByRole("button", { name: /Learn it by dragging/ })).toBeVisible();
  await page.getByRole("button", { name: "Practise something else" }).click();
  await page.reload(); // remembered on this computer
  await page.getByRole("region", { name: "To try again" }).getByRole("button", { name: "Relay operating time" }).click();
  await expect(box).toHaveValue("");
  await expect(page.locator(".sv-given")).toBeVisible();
  const right = (await (await request.post(`${BASE}${url}`, { data: { show: true } })).json()).answer.value;
  await box.fill(String(right));
  await box.press("Enter");
  await expect(page.getByText("That is right.")).toBeVisible();
  await page.getByRole("button", { name: "Practise something else" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Practise" })).toBeVisible();
  await expect(page.getByRole("region", { name: "To try again" })).toHaveCount(0);
});
