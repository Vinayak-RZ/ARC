import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test("a Wheatstone bridge hides the part until the knobs balance it", async ({ page }) => {
  await page.goto(`${BASE}/?view=studio&tab=bridge`);
  const read = page.locator(".ms-read");
  await expect(read).toContainText("Not balanced");
  await expect(read).toContainText("?");
  await page.getByLabel("R3", { exact: true }).fill("235");
  await expect(read).toContainText("235 Ω");
  await expect(read).toContainText("0 V");
  await page.getByRole("button", { name: "New mystery part" }).click();
  await expect(read).toContainText("?");
  await page.getByRole("button", { name: "Show the answer" }).click();
  await expect(read).not.toContainText("?");
});

test("finding the hidden part is counted, and the detector can be heard", async ({ page }) => {
  await page.goto(`${BASE}/?view=studio&tab=bridge`);
  const goal = page.locator(".ms-goal");
  await expect(goal).toContainText("Parts found: 0");
  await page.getByLabel("R3", { exact: true }).fill("100");
  await page.getByLabel("R3", { exact: true }).fill("235");
  await expect(goal).toContainText("Found it in");
  await expect(goal).toContainText("Parts found: 1");
  await expect(page.getByRole("img", { name: "Needle at zero" })).toBeVisible();
  await expect(page.locator(".ms-flow")).toHaveCount(0);
  // A part already looked at does not count again.
  await page.getByRole("button", { name: "New mystery part" }).click();
  await page.getByRole("button", { name: "Show the answer" }).click();
  const answer = (await page.locator(".ms-read div", { hasText: "Unknown resistor" }).locator("dd").innerText()).replace(/[^0-9.]/g, "");
  await page.getByRole("button", { name: "Hide the answer" }).click();
  await page.getByLabel("R3", { exact: true }).fill(answer);
  await expect(page.locator(".ms-read")).toContainText("Balanced");
  await expect(goal).toContainText("Parts found: 1");
  // Only the AC bridges have something to hear.
  await expect(page.getByRole("button", { name: /Listen/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Maxwell", exact: true }).click();
  await page.getByRole("button", { name: /Listen/ }).click();
  await expect(page.getByRole("button", { name: /Listening/ })).toHaveAttribute("aria-pressed", "true");
});

test("the meter link opens on the ammeter, and its range is checked", async ({ page }) => {
  await page.goto(`${BASE}/?view=studio&tab=meter`);
  await expect(page.getByRole("button", { name: "Ammeter", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".ms-read")).toContainText("1.01 Ω");
  await expect(page.locator(".bn-foot")).toContainText("Checked a second way");
});

test("every measurement study fits a phone and passes the accessibility scan", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/?view=studio&tab=bridge`);
  for (const name of ["Wheatstone", "Kelvin", "Maxwell", "Hay", "Schering", "Ammeter", "Voltmeter"]) {
    await page.getByRole("button", { name, exact: true }).click();
    await expect(page.locator(".bn-picture svg")).toBeVisible();
    await expect(page.locator(".ms-read")).not.toContainText(/NaN|undefined|_/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    const scan = await new AxeBuilder({ page }).include(".ms").analyze();
    expect(scan.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  }
});
