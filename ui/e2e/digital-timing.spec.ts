import { test, expect, Page, APIRequestContext } from "@playwright/test";

const BASE = process.env.STUDIO_BASE ?? "http://127.0.0.1:8765";

async function openGolden(page: Page, request: APIRequestContext, golden: string) {
  const r = await request.post(`${BASE}/api/digital-studio/sessions`, {
    data: { title: golden, golden },
  });
  const body = await r.json();
  expect(body.session_id).toBeTruthy();
  await page.goto(`${BASE}/?view=studio&tab=digital&session=${body.session_id}`);
  await expect(page.getByTestId("logic-canvas")).toBeVisible({ timeout: 60_000 });
}

test("hazard_static1 opens in Logic & timing with a glitch on F", async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await openGolden(page, request, "hazard_static1");
  await expect(page.getByTestId("logic-status")).toHaveText("Verified", { timeout: 30_000 });
  await expect(page.getByTestId("critical-delay")).toContainText("6");
  await expect(page.getByTestId("critical-path")).toContainText("F");
  await expect(page.getByTestId("timing-waveform")).toBeVisible();
  await expect(page.getByTestId("critical-marker")).toBeVisible();
  // The example opens on its first hazard, so the glitch is already visible on the Timing tab.
  await expect(page.getByTestId("glitch-F").first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("logic-status")).toHaveCount(1);
  await page.getByRole("tab", { name: /Hazards/ }).click();
  const row = page.getByTestId("hazard-row").first();
  await expect(row).toContainText("static-1");
  await expect(row).toContainText("AC");
  await row.locator(".ds-hazard-main").click();
  await expect(page.getByTestId("glitch-F").first()).toBeVisible({ timeout: 30_000 });
  expect(errors).toEqual([]);
});

test("Add consensus term removes the glitch", async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openGolden(page, request, "hazard_static1");
  await expect(page.getByTestId("logic-status")).toHaveText("Verified", { timeout: 30_000 });
  await page.getByRole("tab", { name: /Hazards/ }).click();
  await page.getByTestId("hazard-row").first().locator(".ds-hazard-main").click();
  await expect(page.getByTestId("glitch-F").first()).toBeVisible({ timeout: 30_000 });
  await page.getByRole("tab", { name: /Hazards/ }).click();
  await page.getByRole("button", { name: "Add consensus term" }).click();
  await expect(page.getByTestId("hazard-notice")).toContainText("Glitch gone: F stays 1 when B changes (A=1, C=1)", { timeout: 30_000 });
  await expect(page.getByTestId("glitch-F")).toHaveCount(0);
  await page.getByRole("tab", { name: "Timing" }).click();
  await expect(page.getByTestId("glitch-F")).toHaveCount(0);
  await expect(page.getByTestId("logic-status")).toHaveText("Verified");
});

test("changing a gate delay updates the critical delay", async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openGolden(page, request, "hazard_static1");
  await expect(page.getByTestId("critical-delay")).toContainText("6", { timeout: 30_000 });
  await page.getByTestId("gate-g3").click();
  const tpd = page.getByLabel("Gate delay tpd_ns");
  const before = await tpd.inputValue();
  await tpd.fill(String(Number(before) + 3));
  await expect(page.getByTestId("critical-delay")).toContainText("9", { timeout: 30_000 });
});

test("view switch and preset menu offer the logic goldens", async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openGolden(page, request, "hazard_static1");
  const preset = page.getByLabel("Preset");
  for (const id of ["hazard_static1", "full_adder_carry", "ripple_carry_2bit"]) {
    await expect(preset.locator(`option[value="${id}"]`)).toHaveCount(1);
  }
  await preset.selectOption("full_adder_carry");
  await expect(page.getByTestId("logic-canvas")).toBeVisible();
  await expect(page.getByTestId("critical-delay")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "State machine" }).click();
  await expect(page.locator(".ds-canvas:not(.ds-logic-canvas)")).toBeVisible();
  await page.getByRole("button", { name: /Logic & timing/ }).click();
  await expect(page.getByTestId("logic-canvas")).toBeVisible();
});

test("undo and redo work from the toolbar and with Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y", async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openGolden(page, request, "hazard_static1");
  await expect(page.getByTestId("critical-delay")).toContainText("6", { timeout: 30_000 });
  const undo = page.getByRole("button", { name: "Undo", exact: true });
  const redo = page.getByRole("button", { name: "Redo", exact: true });
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();

  // Typing "5" then "9" into one gate's delay is a single undo step.
  await page.getByTestId("gate-g3").click();
  const tpd = page.getByLabel("Gate delay tpd_ns");
  await tpd.fill("5");
  await tpd.fill("9");
  await expect(page.getByTestId("critical-delay")).toContainText("13", { timeout: 30_000 });
  await expect(undo).toBeEnabled();

  // Leave the field, then undo with the keyboard.
  await page.getByTestId("logic-canvas").click({ position: { x: 20, y: 20 } });
  await page.keyboard.press("Control+z");
  await expect(page.getByTestId("critical-delay")).toContainText("6", { timeout: 30_000 });
  await expect(undo).toBeDisabled();
  await expect(redo).toBeEnabled();

  await page.keyboard.press("Control+Shift+z");
  await expect(page.getByTestId("critical-delay")).toContainText("13", { timeout: 30_000 });
  await page.keyboard.press("Control+z");
  await expect(page.getByTestId("critical-delay")).toContainText("6", { timeout: 30_000 });
  await page.keyboard.press("Control+y");
  await expect(page.getByTestId("critical-delay")).toContainText("13", { timeout: 30_000 });

  // Toolbar buttons do the same.
  await undo.click();
  await expect(page.getByTestId("critical-delay")).toContainText("6", { timeout: 30_000 });
  await redo.click();
  await expect(page.getByTestId("critical-delay")).toContainText("13", { timeout: 30_000 });
});

test("undo removes an added gate and redo brings it back", async ({ page, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openGolden(page, request, "full_adder_carry");
  const gates = page.locator(".ds-gate-node");
  await expect(gates.first()).toBeVisible({ timeout: 30_000 });
  const before = await gates.count();
  await page.getByRole("button", { name: "Add NOT gate" }).click();
  await page.getByRole("button", { name: "Add AND gate" }).click();
  await expect(gates).toHaveCount(before + 2);
  await page.keyboard.press("Control+z");
  await expect(gates).toHaveCount(before + 1, { timeout: 30_000 });
  await page.keyboard.press("Control+z");
  await expect(gates).toHaveCount(before, { timeout: 30_000 });
  await page.keyboard.press("Control+Shift+z");
  await page.keyboard.press("Control+Shift+z");
  await expect(gates).toHaveCount(before + 2, { timeout: 30_000 });
});
