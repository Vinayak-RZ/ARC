import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const OPEN = `${BASE}/?view=studio&tab=inverter`;

test("a square wave, a stepped wave and PWM give their textbook fundamentals", async ({ page }) => {
  await page.goto(OPEN);
  const out = page.locator(".cp-read .cp-big dd");
  await expect(out).toHaveText("360 V");
  await expect(page.locator(".cp-read")).toContainText("48%");
  await page.getByRole("button", { name: "Stepped" }).click();
  await expect(out).toHaveText("312 V");
  await page.getByRole("button", { name: "PWM" }).click();
  await expect(out).toHaveText("226 V");
});

test("the games are won by stepping, modulating and adding inductance", async ({ page }) => {
  await page.goto(OPEN);
  const goal = page.locator(".cp-mission");
  await page.getByRole("button", { name: "Silence the third" }).click();
  await expect(goal).toContainText("third harmonic");
  await page.getByRole("button", { name: "Stepped" }).click();
  await expect(goal).toContainText("Done");
  await page.getByRole("button", { name: "Make mains" }).click();
  await page.getByRole("button", { name: "PWM" }).click();
  await page.getByLabel("Modulation index", { exact: true }).fill("0.815");
  await expect(goal).toContainText("Done");
  await page.getByRole("button", { name: "Clean current" }).click();
  await page.getByRole("button", { name: "PWM" }).click();
  await page.getByLabel("Load inductance", { exact: true }).fill("100");
  await page.getByLabel("Pulses per cycle", { exact: true }).fill("51");
  await expect(goal).toContainText("Done");
});

test("it can be listened to, fits a phone, passes an accessibility scan and opens the schematic", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(OPEN);
  await page.getByRole("button", { name: "Hear the current" }).click();
  await page.getByRole("button", { name: "PWM" }).click();
  await page.getByRole("button", { name: "Listening" }).click();
  await page.getByRole("button", { name: "❚❚ Pause" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  const scan = await new AxeBuilder({ page }).include(".iv").analyze();
  expect(scan.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  await page.getByRole("button", { name: "Circuit", exact: true }).click();
  await expect(page.locator(".pe-readout-strip")).toBeVisible();
  expect(errors).toEqual([]);
});
