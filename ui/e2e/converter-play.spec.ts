import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const OPEN = `${BASE}/?view=studio&tab=dcdc`;

test("the circuit runs, and turning the duty moves the output to its formula", async ({ page }) => {
  await page.goto(OPEN);
  const out = page.locator(".cp-read .cp-big dd");
  await expect(out).toHaveText("4.8 V");
  await expect(page.locator(".cp-check")).toContainText("the circuit agrees");
  await page.getByLabel("Duty", { exact: true }).fill("75");
  await expect(out).toHaveText("9 V", { timeout: 30_000 });
  await page.getByRole("button", { name: "Boost", exact: true }).click();
  await expect(out).toHaveText("48 V", { timeout: 30_000 });
});

test("a game is won by reaching its voltage, and holding the output survives a second lamp", async ({ page }) => {
  await page.goto(OPEN);
  await page.getByRole("button", { name: "Charge a phone" }).click();
  await expect(page.locator(".cp-mission")).toContainText("Get 5 V");
  await page.getByLabel("Duty", { exact: true }).fill("42");
  await expect(page.locator(".cp-mission")).toContainText("Done", { timeout: 30_000 });
  await page.getByRole("button", { name: "Hold the output" }).click();
  await page.getByRole("button", { name: "Add a second lamp" }).click();
  await expect(page.getByLabel("Duty", { exact: true })).toBeDisabled();
  await expect(page.locator(".cp-read .cp-big dd")).toHaveText(/^(4\.9\d|5(\.0\d)?) V$/, { timeout: 30_000 });
});

test("powering up from zero climbs back to the same output", async ({ page }) => {
  await page.goto(OPEN);
  const out = page.locator(".cp-read .cp-big dd");
  await expect(out).toHaveText("4.8 V");
  await page.getByRole("button", { name: "Power up from zero" }).click();
  await expect(out).not.toHaveText("4.8 V");
  await expect(out).toHaveText("4.8 V", { timeout: 30_000 });
});

test("a light load makes the coil current stop", async ({ page }) => {
  await page.goto(OPEN);
  await page.getByLabel("Load resistance", { exact: true }).fill("200");
  await expect(page.locator(".cp-read")).toContainText("stops each period", { timeout: 30_000 });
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

test("values survive a look at Circuit", async ({ page }) => {
  await page.goto(OPEN);
  await page.getByLabel("Duty", { exact: true }).fill("70");
  await page.getByRole("button", { name: "Circuit", exact: true }).click();
  await page.getByRole("button", { name: "Play", exact: true }).first().click();
  await expect(page.getByLabel("Duty", { exact: true })).toHaveValue("70");
});
