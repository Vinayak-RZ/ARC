import { test, expect } from "@playwright/test";
import { circuitLayoutProblem, prepareTheme, reinforceTheme, svgAxisOverlapProblem } from "./layout-helpers.js";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test.describe("Circuit sandbox", () => {
  test("results help dialog explains the measured values; Esc closes it and focus returns", async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1536, height: 864 });
    await page.goto(`${BASE}/?view=studio&tab=circuits`);
    await page.locator("#cs-preset").selectOption("rlc");
    await page.locator(".part-ref", { hasText: "V1" }).waitFor();
    const help = page.getByTestId("help-circuit-results");
    await expect(help).toBeVisible();
    const box = await help.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(31);
    await help.click();
    const dialog = page.getByRole("dialog", { name: "Reading the circuit results" });
    await expect(dialog.getByRole("heading", { name: "Reading the circuit results" })).toBeVisible();
    await expect(dialog).toContainText("Settling time (2%)");
    expect(await dialog.locator(".hd-body").evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("help-dialog")).toHaveCount(0);
    await expect(help).toBeFocused();
  });

  test("Series RLC simulate reports Vc,peak near 11.630 V with unit", async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await prepareTheme(page, "light");
    await page.goto(`${BASE}/?view=studio&tab=circuits`);
    await reinforceTheme(page, "light");
    await page.evaluate(() => {
      localStorage.removeItem("arc-circuit-sandbox-v1");
      localStorage.removeItem("arc-circuit-sandbox-v1:meta");
    });
    await page.reload();
    await reinforceTheme(page, "light");
    await page.locator("#cs-preset").selectOption("rlc");
    await page.locator(".part-ref", { hasText: "V1" }).waitFor();
    const simBtn = page.getByTestId("run-simulation");
    await Promise.all([
      page.waitForResponse((r) => r.url().includes("/api/circuit-sandbox/simulate") && r.status() === 200),
      simBtn.click(),
    ]);
    await expect(page.locator(".studio-circuit-results .se-waveform")).toBeVisible({ timeout: 30000 });
    const peak = page.getByTestId("measured-vc-peak");
    await expect(peak).toBeVisible();
    const peakText = await peak.innerText();
    const m = peakText.match(/([\d.]+)\s*V/);
    expect(m).toBeTruthy();
    const v = parseFloat(m![1]);
    expect(Number.isFinite(v)).toBeTruthy();
    expect(Math.abs(v - 11.63) / 11.63).toBeLessThan(0.005);
    await expect(page.getByTestId("measured-t-peak")).toContainText("3.628");
    await expect(page.locator(".cs-unverified-pill")).toContainText("Unchecked");
    expect(await circuitLayoutProblem(page)).toBeNull();
    expect(await svgAxisOverlapProblem(page, ".studio-circuit-results .se-waveform")).toBeNull();
  });

  test("Add component then undo/redo restores graph", async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await prepareTheme(page, "light");
    await page.goto(`${BASE}/?view=studio&tab=circuits`);
    await reinforceTheme(page, "light");
    await page.evaluate(() => {
      localStorage.removeItem("arc-circuit-sandbox-v1");
      localStorage.removeItem("arc-circuit-sandbox-v1:meta");
    });
    await page.reload();
    await reinforceTheme(page, "light");
    await page.locator("#cs-preset").selectOption("rlc");
    await page.locator(".part-ref", { hasText: "R1" }).waitFor();
    const before = await page.locator(".react-flow__node").count();

    await page.getByRole("button", { name: "Add component" }).click();
    await page.getByRole("menuitem", { name: "Resistor" }).click();
    await expect(page.locator(".react-flow__node")).toHaveCount(before + 1);
    await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();

    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.locator(".react-flow__node")).toHaveCount(before);
    await expect(page.getByRole("button", { name: "Redo" })).toBeEnabled();

    await page.getByRole("button", { name: "Redo" }).click();
    await expect(page.locator(".react-flow__node")).toHaveCount(before + 1);

    // The results dock stays one bar until the first run; opening a tab gives it room.
    const dock = page.locator(".cs-studio-v2 .studio-circuit-results");
    expect(await dock.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThan(60);
    await page.getByRole("tab", { name: "Waveforms" }).click();
    await expect.poll(() => dock.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(240);
  });
});
