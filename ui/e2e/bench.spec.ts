import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";
const TABS = ["power", "smith", "circuit"]; // bridge and meter: measure.spec.ts, machine: machines.spec.ts

test("typing keeps the cursor, the slider follows, and a wrong number says what is allowed", async ({ page }) => {
  await page.goto(`${BASE}/?view=studio&tab=machine`);
  await page.getByRole("button", { name: "DC motor" }).click();
  const speed = page.locator(".bn-tell > div", { hasText: "Speed" }).locator("dd");
  await expect(speed).toHaveText("1684 rpm");
  const load = page.getByLabel("Load torque", { exact: true });
  await load.click();
  await load.press("Control+a");
  await load.pressSequentially("30", { delay: 250 }); // longer than one reply takes
  await expect(load).toBeFocused();
  await expect(speed).toHaveText("1651 rpm");
  await expect(page.getByLabel("Load torque, slider")).toHaveValue("30");
  await load.fill("200");
  await expect(page.getByText("Between 0 and 100 N·m")).toBeVisible();
  await expect(speed).toHaveText("1651 rpm");
  await page.getByRole("button", { name: "Back to the starting values" }).click();
  await expect(speed).toHaveText("1684 rpm");
});

test("a line that cannot carry the load says so", async ({ page }) => {
  await page.goto(`${BASE}/?view=studio&tab=power`);
  await expect(page.locator(".bn-tell")).toContainText("10.08 kV");
  await page.getByLabel("Power the town takes", { exact: true }).fill("30");
  await expect(page.getByRole("alert")).toContainText("collapses");
  await page.getByLabel("Power the town takes", { exact: true }).fill("1");
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("the dot on the Smith chart can be dragged to a match", async ({ page }) => {
  await page.goto(`${BASE}/?view=studio&tab=smith&pm=chart`);
  const box = (await page.locator(".bn-smith").boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.42);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator(".bn-say")).toContainText("Matched");
  await expect(page.getByLabel("Resistance of the load", { exact: true })).toHaveValue(/^(49|50|51)$/);
});

for (const tab of TABS) {
  test(`${tab}: every study shows results, fits a phone and passes the accessibility scan`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${BASE}/?view=studio&tab=${tab}${tab === "smith" ? "&pm=chart" : ""}`);
    await expect(page.locator(".bn-tell dd").first()).toBeVisible();
    const kinds = page.locator(".bn-kinds button");
    for (let i = 0; i < Math.max(1, await kinds.count()); i += 1) {
      if (await kinds.count()) await kinds.nth(i).click();
      await expect(page.locator(".bn-picture svg")).toBeVisible();
      await expect(page.locator(".bn-tell")).not.toContainText(/NaN|undefined|_/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    }
    const scan = await new AxeBuilder({ page }).include(".bn").analyze();
    expect(scan.violations.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });
}

test("converter studios: a value typed in a box changes the part and the answer", async ({ page }) => {
  await page.goto(`${BASE}/?view=studio&tab=dcdc&pm=circuit`);
  const out = page.locator(".pe-readout-strip > div", { hasText: "Output (V)" }).locator("dd");
  await expect(out).toHaveText("4.80");
  const box = page.getByLabel("Input voltage (V)", { exact: true });
  await box.fill("");
  await box.pressSequentially("24", { delay: 250 });
  await expect(box).toBeFocused();
  await expect(out).toHaveText("9.60");
  await expect(page.locator(".part-value", { hasText: "24 V" })).toBeVisible();
  await page.goto(`${BASE}/?view=studio&tab=rectifier&pm=circuit`);
  await page.getByLabel("Supply, rms (V)", { exact: true }).fill("115");
  await expect(page.locator(".pe-readout-strip dd").first()).toHaveText("96.60");
  // A three-phase supply is three sources, and they stay equal.
  await page.getByRole("button", { name: "3-phase full" }).first().click();
  await page.getByLabel("Supply, line to line, rms (V)", { exact: true }).fill("400");
  await expect(page.locator(".pe-readout-strip dd").first()).toHaveText("467.8");
  await expect(page.locator(".part-value", { hasText: "400 V" })).toHaveCount(3);
  await expect(page.locator(".part-value", { hasText: "closed" })).toHaveCount(0);
  await page.goto(`${BASE}/?view=studio&tab=inverter&pm=circuit`);
  await expect(page.locator(".pe-readout-strip dd").first()).toHaveText("127.3");
  await expect(page.getByLabel(/Modulation/)).toHaveCount(0); // a square wave has none
  await page.getByRole("button", { name: "Pulse width (SPWM)" }).first().click();
  await expect(page.locator(".pe-readout-strip dd").first()).toHaveText("80.00");
  await page.getByLabel(/Modulation/).fill("0.5");
  await expect(page.locator(".pe-readout-strip dd").first()).toHaveText("50.00");
});
