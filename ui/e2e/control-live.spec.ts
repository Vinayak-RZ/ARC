import { test, expect } from "@playwright/test";

const BASE = process.env.ARC_UI_URL || "http://127.0.0.1:8765";

test("Live: dragging Kp changes the response, and one undo takes the whole drag back", async ({ page, request }) => {
  const { session_id: sid } = await (await request.post(`${BASE}/api/control-studio/sessions`, { data: { title: "live", golden: "pid_dc_motor" } })).json();
  const saved = async () => (await (await request.get(`${BASE}/api/control-studio/sessions/${sid}`)).json()).diagram.blocks.find((b: { type: string }) => b.type === "pid").params.kp;
  const before = await saved();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${BASE}/?view=studio&tab=control&session=${sid}`);
  const status = page.getByTestId("cs-results-status");
  await expect(status).toHaveText("Verified", { timeout: 60_000 });
  await page.locator(".react-flow__node", { hasText: "PID" }).click();
  await expect(page.getByLabel("Kp, slider")).toHaveCount(0); // off until chosen
  await page.getByRole("switch", { name: "Live" }).click();
  const slider = page.getByLabel("Kp, slider");
  const curve = page.locator(".studio-step-svg path").first();
  const crossover = page.locator(".studio-margin", { hasText: "Gain crossover" });
  const was = await crossover.innerText();
  await expect(slider).toHaveValue(String(before));
  const box = (await slider.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 3; i <= 9; i += 1) {
    await page.mouse.move(box.x + (box.width * i) / 10, box.y + box.height / 2);
    await page.waitForTimeout(60);
  }
  await page.mouse.up();
  const now = Number(await slider.inputValue());
  expect(now).toBeGreaterThan(before * 2);
  await expect(crossover).not.toHaveText(was);
  await expect(status).toHaveText("Verified");
  await expect(page.locator(".studio-results .cs-stale-banner")).toHaveCount(0);
  await expect(curve).toBeVisible();
  await expect.poll(saved).toBe(now);
  await expect(slider).toHaveValue(String(now)); // the saved copy did not pull it back
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(saved).toBe(before);
  await expect(status).toHaveText("Verified");
});
