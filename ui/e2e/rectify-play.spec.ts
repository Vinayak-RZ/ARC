import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const OPEN = `${BASE}/?view=studio&tab=rectifier`;

test("the firing angle chops the output, and the formula agrees", async ({ page }) => {
  await page.goto(OPEN);
  const out = page.locator(".cp-read .cp-big dd");
  await expect(out).toHaveText("207 V");
  await expect(page.locator(".cp-check")).toContainText("the circuit agrees");
  await page.getByLabel("Firing angle", { exact: true }).fill("90");
  await expect(out).toHaveText("104 V");
  await page.getByLabel("Firing angle", { exact: true }).fill("0");
  const ripple = page.locator(".cp-read div", { hasText: "Ripple" }).locator("dd");
  const bare = parseFloat(await ripple.innerText());
  await page.getByRole("button", { name: "Coil", exact: true }).click();
  await expect.poll(async () => parseFloat(await ripple.innerText())).toBeLessThan(bare / 2);
  await expect(page.locator(".cp-check")).toContainText("evens out");
  await page.getByRole("button", { name: "Nothing" }).click();
  await page.getByRole("button", { name: "3-phase bridge" }).click();
  await page.getByLabel("Firing angle", { exact: true }).fill("0");
  await expect(out).toHaveText("311 V");
});

test("the games are won by dimming, smoothing and changing the bridge", async ({ page }) => {
  await page.goto(OPEN);
  const goal = page.locator(".cp-mission");
  await page.getByRole("button", { name: "Dim to half" }).click();
  await expect(goal).toContainText("104 V");
  await page.getByLabel("Firing angle", { exact: true }).fill("90");
  await expect(goal).toContainText("Done");
  await page.getByRole("button", { name: "Stop the flicker" }).click();
  await page.getByRole("button", { name: "Capacitor" }).click();
  await page.getByLabel("Capacitance", { exact: true }).fill("2200");
  await expect(goal).toContainText("Done");
  await page.getByRole("button", { name: "Smooth with no parts" }).click();
  await expect(goal).not.toContainText("Done");
  await page.getByRole("button", { name: "3-phase bridge" }).click();
  await expect(goal).toContainText("Done");
});

test("it pauses, opens the schematic, and passes an accessibility scan on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(OPEN);
  await page.getByRole("button", { name: "❚❚ Pause" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  const scan = await new AxeBuilder({ page }).include(".rc").analyze();
  expect(scan.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  await page.getByRole("button", { name: "Circuit", exact: true }).click();
  await expect(page.locator(".pe-readout-strip")).toBeVisible();
});
