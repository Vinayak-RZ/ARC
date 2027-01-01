import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const OPEN = `${BASE}/?view=studio&tab=smith`;

test("changing the load changes what comes back", async ({ page }) => {
  await page.goto(OPEN);
  const back = page.locator(".cp-read .cp-big dd");
  await expect(back).toHaveText("50%");
  await page.getByLabel("Load resistance", { exact: true }).fill("50");
  await expect(back).toHaveText("0%");
  await page.getByRole("button", { name: "Show the two waves" }).click();
  await expect(page.locator(".ln-home")).toHaveCount(1);
});

test("the games are won by matching the load, tuning a stub and reflecting everything", async ({ page }) => {
  await page.goto(OPEN);
  const goal = page.locator(".cp-mission");
  await page.getByRole("button", { name: "Kill the echo" }).click();
  await page.getByLabel("Load resistance", { exact: true }).fill("50");
  await page.getByLabel("Load reactance", { exact: true }).fill("0");
  await expect(goal).toContainText("Done");
  await page.getByRole("button", { name: "Match with a stub" }).click();
  await expect(goal).toContainText("stuck");
  await page.getByLabel("Stub distance from the load", { exact: true }).fill("0.2");
  await page.getByLabel("Stub length", { exact: true }).fill("0.125");
  await expect(goal).toContainText("Done");
  await page.getByRole("button", { name: "Make a mirror" }).click();
  await page.getByLabel("Load resistance", { exact: true }).fill("0");
  await expect(goal).toContainText("Done");
});

test("it fits a phone, passes an accessibility scan and opens the chart study", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(OPEN);
  await page.getByRole("button", { name: "❚❚ Pause" }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  const scan = await new AxeBuilder({ page }).include(".ln").analyze();
  expect(scan.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  await page.getByRole("button", { name: "Chart", exact: true }).click();
  await expect(page.locator(".bn-smith")).toBeVisible();
});
