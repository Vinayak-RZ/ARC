import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const OPEN = `${BASE}/?view=studio&tab=dcdc`;

test("duty changes the output, and scrubbing time opens and closes the switch", async ({ page }) => {
  await page.goto(OPEN);
  const out = page.locator(".cp-read .cp-big dd");
  await expect(out).toHaveText("4.8 V");
  await page.getByLabel(/^Duty/, { exact: false }).first().fill("75");
  await expect(out).toHaveText("9 V");
  const time = page.getByLabel("Moment in time");
  await time.fill("100");
  await expect(page.locator(".cp-say")).toContainText("Switch closed");
  await time.fill("450");
  await expect(page.locator(".cp-say")).toContainText("Switch open");
  await page.getByRole("button", { name: "Boost", exact: true }).click();
  await expect(out).toHaveText("48 V");
});

test("a light load makes the inductor current stop", async ({ page }) => {
  await page.goto(OPEN);
  await page.getByLabel("Load resistance", { exact: true }).fill("200");
  await expect(page.locator(".cp-read")).toContainText("Stops each period");
});

test("Circuit is still one click away", async ({ page }) => {
  await page.goto(OPEN);
  await page.getByRole("button", { name: "Circuit", exact: true }).click();
  await expect(page.locator(".pe-readout-strip")).toBeVisible();
  await page.getByRole("button", { name: "Play", exact: true }).first().click();
  await expect(page.locator(".cp-circuit")).toBeVisible();
});

test("fits a phone and passes the accessibility scan", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(OPEN);
  for (const name of ["Buck", "Boost", "Buck-boost"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.locator(".cp-circuit")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    const scan = await new AxeBuilder({ page }).include(".cp").analyze();
    expect(scan.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  }
});

test("values survive a look at Circuit, and an impossible setting is called rough", async ({ page }) => {
  await page.goto(OPEN);
  await page.getByLabel(/^Duty/).first().fill("70");
  await page.getByRole("button", { name: "Circuit", exact: true }).click();
  await page.getByRole("button", { name: "Play", exact: true }).first().click();
  await expect(page.locator(".cp-read .cp-big dd")).toHaveText("8.4 V");
  await expect(page.locator(".cp-rough")).toHaveCount(0);
  await page.getByLabel("Capacitance", { exact: true }).fill("5");
  await page.getByLabel("Switching frequency", { exact: true }).fill("5");
  await page.getByLabel("Inductance", { exact: true }).fill("5");
  await page.getByLabel("Load resistance", { exact: true }).fill("1");
  await expect(page.locator(".cp-rough")).toContainText("too small");
});
